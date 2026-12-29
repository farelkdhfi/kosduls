package server

import (
	"errors"
	"net/http"
	"slices"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"kosduls/backend/internal/db"
)

const (
	complaintUploadPath = "/api/v1/tenant/complaints"
	maxOpenComplaints   = 10
)

func (s *Server) listTenantLeases(c *gin.Context) {
	rows, err := s.queries.ListTenantActiveLeases(c.Request.Context(), currentUser(c).ID)
	if err != nil {
		s.internalError(c, "ambil sewa penyewa", err)
		return
	}
	out := make([]gin.H, len(rows))
	for i, l := range rows {
		out[i] = gin.H{
			"id": l.ID, "start_date": l.StartDate.Time.Format(time.DateOnly), "monthly_rent": l.MonthlyRent, "deposit": l.Deposit, "due_day": l.DueDay,
			"unit_name": l.UnitName, "property_name": l.PropertyName, "address": l.Address, "city": l.City,
			"latitude": float8Ptr(l.Latitude), "longitude": float8Ptr(l.Longitude), "rules": l.Rules,
		}
	}
	respondData(c, http.StatusOK, out)
}

func (s *Server) listTenantComplaints(c *gin.Context) {
	rows, err := s.queries.ListTenantComplaints(c.Request.Context(), currentUser(c).ID)
	if err != nil {
		s.internalError(c, "ambil keluhan", err)
		return
	}
	respondData(c, http.StatusOK, rows)
}

// createComplaint menerima multipart/form-data, karena fotonya boleh ada dan
// boleh tidak.
func (s *Server) createComplaint(c *gin.Context) {
	allowSlowUpload(c)
	if err := c.Request.ParseMultipartForm(maxPhotoBytes); err != nil {
		if tooLarge := (*http.MaxBytesError)(nil); errors.As(err, &tooLarge) {
			respondError(c, http.StatusRequestEntityTooLarge, "body_too_large", "Ukuran foto paling besar 10 MB.")
			return
		}
		respondError(c, http.StatusBadRequest, "invalid_upload", "Data yang dikirim tidak bisa dibaca. Coba lagi.")
		return
	}

	f := checker{}
	title := f.text("title", c.PostForm("title"), true, 100)
	description := f.text("description", c.PostForm("description"), true, 1000)
	leaseID, err := strconv.ParseInt(c.PostForm("lease_id"), 10, 64)
	f.require(err == nil, "lease_id", "Pilih huniannya.")
	if f.failed(c) {
		return
	}

	ctx, tenant := c.Request.Context(), currentUser(c)
	open, err := s.queries.CountOpenComplaints(ctx, tenant.ID)
	if err != nil {
		s.internalError(c, "hitung keluhan", err)
		return
	}
	if open >= maxOpenComplaints {
		respondError(c, http.StatusConflict, "too_many_open", "Masih ada 10 keluhan yang belum selesai. Tunggu sampai ada yang selesai, atau hubungi pemilik.")
		return
	}

	var photoID pgtype.Text
	if len(c.Request.MultipartForm.File["photo"]) > 0 {
		if s.photos == nil {
			respondError(c, http.StatusServiceUnavailable, "photos_unavailable", "Penyimpanan foto belum diatur di server.")
			return
		}
		image, ok := s.readImage(c, "photo")
		if !ok {
			return
		}
		id, err := s.photos.UploadPrivate(ctx, image)
		if s.uploadFailed(c, "photo", err) {
			return
		}
		photoID = pgtype.Text{String: id, Valid: true}
	}

	id, err := s.queries.CreateComplaint(ctx, db.CreateComplaintParams{
		LeaseID: leaseID, TenantID: tenant.ID, Title: title, Description: description, PhotoPublicID: photoID,
	})
	if err != nil {
		if photoID.Valid {
			s.removePrivateFile(c, photoID.String)
		}
		if errors.Is(err, pgx.ErrNoRows) {
			respondLeaseNotFound(c)
			return
		}
		s.internalError(c, "simpan keluhan", err)
		return
	}
	s.logActivity(c, "create", "complaint", id, title)
	respondData(c, http.StatusCreated, gin.H{"id": id})
}

func validComplaintStatus(status string) bool {
	return slices.Contains([]string{"baru", "dikerjakan", "selesai"}, status)
}

func (s *Server) listComplaints(c *gin.Context) {
	f := checker{}
	status, page := c.Query("status"), f.page(c)
	f.require(status == "" || validComplaintStatus(status), "status", "Status tidak dikenal.")
	if f.failed(c) {
		return
	}
	rows, err := s.queries.ListComplaints(c.Request.Context(), db.ListComplaintsParams{
		Status:    db.NullComplaintStatus{ComplaintStatus: db.ComplaintStatus(status), Valid: status != ""},
		PageLimit: rowsPerPage, PageOffset: int32((page - 1) * rowsPerPage),
	})
	if err != nil {
		s.internalError(c, "ambil keluhan", err)
		return
	}
	var total int64
	out := make([]gin.H, len(rows))
	for i, r := range rows {
		total = r.Total
		out[i] = gin.H{
			"id": r.ID, "title": r.Title, "description": r.Description, "status": r.Status, "owner_note": r.OwnerNote, "has_photo": r.HasPhoto,
			"created_at": r.CreatedAt.Time, "updated_at": r.UpdatedAt.Time, "unit_name": r.UnitName, "property_name": r.PropertyName,
			"tenant_id": r.TenantID, "tenant_name": r.TenantName, "tenant_phone": r.TenantPhone,
		}
	}
	respondPage(c, out, page, rowsPerPage, total)
}

func (s *Server) updateComplaint(c *gin.Context) {
	id, ok := pathID(c)
	if !ok {
		return
	}
	var in struct {
		Status    string `json:"status"`
		OwnerNote string `json:"owner_note"`
	}
	if !decodeJSON(c, &in) {
		return
	}
	f := checker{}
	f.require(validComplaintStatus(in.Status), "status", "Status tidak dikenal.")
	note := f.text("owner_note", in.OwnerNote, false, 1000)
	if f.failed(c) {
		return
	}
	row, err := s.queries.UpdateComplaint(c.Request.Context(), db.UpdateComplaintParams{ID: id, Status: db.ComplaintStatus(in.Status), OwnerNote: note})
	if errors.Is(err, pgx.ErrNoRows) {
		respondComplaintNotFound(c)
		return
	}
	if err != nil {
		s.internalError(c, "ubah keluhan", err)
		return
	}
	action := in.Status
	if string(row.OldStatus) == in.Status {
		action = "reply"
	}
	s.logActivity(c, action, "complaint", id, row.Title)
	c.Status(http.StatusNoContent)
}

func (s *Server) complaintPhoto(c *gin.Context) {
	id, ok := pathID(c)
	if !ok {
		return
	}
	user := currentUser(c)
	row, err := s.queries.GetComplaintPhoto(c.Request.Context(), id)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		s.internalError(c, "ambil foto keluhan", err)
		return
	}
	// Keluhan orang lain dijawab sama persis dengan keluhan yang tidak ada.
	if err != nil || user.Role != db.UserRoleOwner && row.TenantID != user.ID {
		respondComplaintNotFound(c)
		return
	}
	if !row.PhotoPublicID.Valid || s.photos == nil {
		respondError(c, http.StatusNotFound, "photo_not_found", "Keluhan ini tidak punya foto.")
		return
	}
	s.sendPrivateImage(c, row.PhotoPublicID.String)
}

func respondComplaintNotFound(c *gin.Context) {
	respondError(c, http.StatusNotFound, "complaint_not_found", "Keluhan ini tidak ditemukan.")
}
