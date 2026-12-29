package server

import (
	"errors"
	"net/http"
	"slices"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5"

	"kosduls/backend/internal/db"
)

const (
	maxInquiriesPerHour = 5
	inquiriesPerPage    = 20
)

type inquiryJSON struct {
	ID            int64            `json:"id"`
	Type          db.InquiryType   `json:"type"`
	Status        db.InquiryStatus `json:"status"`
	Name          string           `json:"name"`
	Phone         string           `json:"phone"`
	PreferredDate string           `json:"preferred_date"`
	Message       string           `json:"message"`
	OwnerNote     string           `json:"owner_note"`
	CreatedAt     time.Time        `json:"created_at"`
	UnitID        int64            `json:"unit_id"`
	UnitName      string           `json:"unit_name"`
	PropertyName  string           `json:"property_name"`
}

// createInquiry terbuka untuk umum, jadi jumlahnya dibatasi per alamat IP.
func (s *Server) createInquiry(c *gin.Context) {
	var in struct {
		UnitSlug      string `json:"unit_slug"`
		Type          string `json:"type"`
		Name          string `json:"name"`
		Phone         string `json:"phone"`
		PreferredDate string `json:"preferred_date"`
		Message       string `json:"message"`
	}
	if !decodeJSON(c, &in) {
		return
	}
	f := checker{}
	f.require(in.Type == "survei" || in.Type == "booking", "type", "Pilih survei atau booking.")
	name := f.text("name", in.Name, true, 100)
	phone := f.phone("phone", in.Phone)
	message := f.text("message", in.Message, false, 1000)
	date := f.date("preferred_date", in.PreferredDate, today(), today().AddDate(0, 3, 0), "Pilih tanggal dari hari ini sampai tiga bulan ke depan.")
	if f.failed(c) {
		return
	}

	ctx, ip := c.Request.Context(), s.clientIP(c)
	sent, err := s.queries.CountRecentInquiries(ctx, &ip)
	if err != nil {
		s.internalError(c, "hitung permintaan", err)
		return
	}
	if sent >= maxInquiriesPerHour {
		c.Header("Retry-After", "3600")
		respondError(c, http.StatusTooManyRequests, "too_many_attempts", "Sudah banyak permintaan dari jaringan ini. Coba lagi satu jam lagi, atau hubungi pemilik lewat WhatsApp.")
		return
	}

	unit, err := s.queries.GetCatalogUnit(ctx, in.UnitSlug)
	if errors.Is(err, pgx.ErrNoRows) {
		respondUnitNotFound(c)
		return
	}
	if err != nil {
		s.internalError(c, "ambil unit", err)
		return
	}
	if unit.Status != "tersedia" {
		respondError(c, http.StatusConflict, "unit_unavailable", "Hunian ini sudah tidak kosong. Coba pilih yang lain.")
		return
	}

	err = s.queries.CreateInquiry(ctx, db.CreateInquiryParams{
		UnitID: unit.ID, Type: db.InquiryType(in.Type), Name: name, Phone: phone, PreferredDate: date, Message: message, SenderIp: &ip,
	})
	if violates(err, "inquiries_one_open_per_phone") {
		respondError(c, http.StatusConflict, "already_requested", "Permintaan dari nomor ini sudah kami terima. Tunggu kabar dari pemilik ya.")
		return
	}
	if err != nil {
		s.internalError(c, "simpan permintaan", err)
		return
	}
	respondData(c, http.StatusCreated, gin.H{"status": "baru"})
}

func validInquiryStatus(status string) bool {
	return slices.Contains([]string{"baru", "diproses", "diterima", "ditolak"}, status)
}

func (s *Server) listInquiries(c *gin.Context) {
	f := checker{}
	status := c.Query("status")
	f.require(status == "" || validInquiryStatus(status), "status", "Status tidak dikenal.")
	page, err := strconv.ParseInt(c.DefaultQuery("page", "1"), 10, 64)
	f.require(err == nil && page >= 1 && page <= maxPage, "page", "Halaman tidak dikenal.")
	if f.failed(c) {
		return
	}
	rows, err := s.queries.ListInquiries(c.Request.Context(), db.ListInquiriesParams{
		Status:    db.NullInquiryStatus{InquiryStatus: db.InquiryStatus(status), Valid: status != ""},
		PageLimit: inquiriesPerPage, PageOffset: int32((page - 1) * inquiriesPerPage),
	})
	if err != nil {
		s.internalError(c, "ambil permintaan", err)
		return
	}
	var total int64
	out := make([]inquiryJSON, len(rows))
	for i, r := range rows {
		total = r.Total
		out[i] = inquiryJSON{
			ID: r.ID, Type: r.Type, Status: r.Status, Name: r.Name, Phone: r.Phone, PreferredDate: r.PreferredDate.Time.Format(time.DateOnly),
			Message: r.Message, OwnerNote: r.OwnerNote, CreatedAt: r.CreatedAt.Time, UnitID: r.UnitID, UnitName: r.UnitName, PropertyName: r.PropertyName,
		}
	}
	respondPage(c, out, page, inquiriesPerPage, total)
}

func (s *Server) updateInquiry(c *gin.Context) {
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
	f.require(validInquiryStatus(in.Status), "status", "Status tidak dikenal.")
	note := f.text("owner_note", in.OwnerNote, false, 1000)
	if f.failed(c) {
		return
	}
	name, err := s.queries.UpdateInquiry(c.Request.Context(), db.UpdateInquiryParams{ID: id, Status: db.InquiryStatus(in.Status), OwnerNote: note})
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		respondError(c, http.StatusNotFound, "inquiry_not_found", "Permintaan ini tidak ditemukan.")
	case violates(err, "inquiries_one_open_per_phone"):
		respondError(c, http.StatusConflict, "already_requested", "Nomor ini sudah punya permintaan lain yang masih terbuka untuk hunian yang sama.")
	case err != nil:
		s.internalError(c, "ubah permintaan", err)
	default:
		s.logActivity(c, in.Status, "inquiry", id, name)
		c.Status(http.StatusNoContent)
	}
}
