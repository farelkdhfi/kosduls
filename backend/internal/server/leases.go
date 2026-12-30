package server

import (
	"errors"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"kosduls/backend/internal/db"
)

type leaseTerms struct {
	MonthlyRent int64 `json:"monthly_rent"`
	Deposit     int64 `json:"deposit"`
	DueDay      int16 `json:"due_day"`
}

func (in leaseTerms) check(f checker) {
	// Rp0 berarti penghuni gratis dan tidak pernah ditagih.
	f.require(in.MonthlyRent >= 0 && in.MonthlyRent <= maxPrice, "monthly_rent", "Isi harga sewa antara Rp0 dan Rp1 miliar.")
	f.deposit("deposit", in.Deposit)
	f.dueDay("due_day", in.DueDay)
}

func (s *Server) createLease(c *gin.Context) {
	var in struct {
		TenantID  int64  `json:"tenant_id"`
		UnitID    int64  `json:"unit_id"`
		StartDate string `json:"start_date"`
		// Kosong berarti bulan ini, atau bulan masuknya kalau baru masuk nanti.
		BillingStart string `json:"billing_start"`
		leaseTerms
	}
	if !decodeJSON(c, &in) {
		return
	}
	f := checker{}
	f.require(in.UnitID > 0, "unit_id", "Pilih hunian yang disewa.")
	// Sewa yang sudah lama berjalan juga perlu bisa dimasukkan.
	start := f.date("start_date", in.StartDate, today().AddDate(-10, 0, 0), today().AddDate(0, 3, 0), "Pilih tanggal dari 10 tahun lalu sampai tiga bulan ke depan.")
	in.leaseTerms.check(f)
	firstMonth := start.Time.AddDate(0, 0, 1-start.Time.Day())
	billing := f.month("billing_start", in.BillingStart)
	if !billing.Valid {
		billing = pgtype.Date{Time: firstMonth, Valid: true}
		if billing.Time.Before(thisMonth()) {
			billing.Time = thisMonth()
		}
	}
	if len(f) == 0 {
		f.require(!billing.Time.Before(firstMonth), "billing_start", "Tidak boleh sebelum bulan masuknya.")
		f.require(!billing.Time.Before(thisMonth().AddDate(-2, 0, 0)) && !billing.Time.After(thisMonth().AddDate(1, 0, 0)),
			"billing_start", "Pilih bulan dari dua tahun lalu sampai satu tahun ke depan.")
	}
	if f.failed(c) {
		return
	}

	id, err := s.queries.CreateLease(c.Request.Context(), db.CreateLeaseParams{
		UnitID: in.UnitID, TenantID: in.TenantID, StartDate: start, MonthlyRent: in.MonthlyRent, Deposit: in.Deposit, DueDay: in.DueDay, BillingStart: billing,
	})
	switch {
	// Dua orang bisa menekan tombol bersamaan. Aturan di database yang
	// memastikan hanya satu yang berhasil.
	case violates(err, "leases_one_active_per_unit"):
		respondError(c, http.StatusConflict, "unit_occupied", "Hunian ini sudah ditempati. Pilih yang lain.")
	case errors.Is(err, pgx.ErrNoRows):
		respondError(c, http.StatusConflict, "lease_not_possible", "Sewa belum bisa dimulai. Pastikan akun penyewa aktif dan huniannya tidak sedang diperbaiki.")
	case err != nil:
		s.internalError(c, "mulai sewa", err)
	default:
		s.logActivity(c, "create", "lease", id, "")
		respondData(c, http.StatusCreated, gin.H{"id": id})
	}
}

func (s *Server) updateLease(c *gin.Context) {
	id, ok := pathID(c)
	if !ok {
		return
	}
	var in leaseTerms
	if !decodeJSON(c, &in) {
		return
	}
	f := checker{}
	in.check(f)
	if f.failed(c) {
		return
	}
	n, err := s.queries.UpdateLease(c.Request.Context(), db.UpdateLeaseParams{
		ID: id, MonthlyRent: in.MonthlyRent, Deposit: in.Deposit, DueDay: in.DueDay, Today: pgtype.Date{Time: today(), Valid: true},
	})
	if err != nil {
		s.internalError(c, "ubah sewa", err)
		return
	}
	if n == 0 {
		respondLeaseNotFound(c)
		return
	}
	s.logActivity(c, "update", "lease", id, "")
	c.Status(http.StatusNoContent)
}

func (s *Server) endLease(c *gin.Context) {
	id, ok := pathID(c)
	if !ok {
		return
	}
	var in struct {
		EndDate string `json:"end_date"`
	}
	if !decodeJSON(c, &in) {
		return
	}
	ctx := c.Request.Context()
	lease, err := s.queries.GetLease(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) || err == nil && !lease.IsActive {
		respondLeaseNotFound(c)
		return
	}
	if err != nil {
		s.internalError(c, "ambil sewa", err)
		return
	}
	f := checker{}
	// Hunian langsung tampil kosong, jadi sewa baru bisa diakhiri di hari
	// penyewa keluar, bukan sebelumnya.
	end := f.date("end_date", in.EndDate, lease.StartDate.Time, today(), "Pilih tanggal dari "+lease.StartDate.Time.Format("02-01-2006")+" sampai hari ini.")
	if lease.StartDate.Time.After(today()) {
		// Batal sebelum masuk: sewanya dicatat berakhir di tanggal mulai.
		delete(f, "end_date")
		end.Time, end.Valid = lease.StartDate.Time, true
	}
	if f.failed(c) {
		return
	}
	// Tagihan yang sudah waktunya muncul dibuat dulu, supaya tidak ada bulan
	// yang terlewat hanya karena belum sempat dibuka siapa pun.
	if err := s.generateInvoices(ctx); err != nil {
		s.internalError(c, "buat tagihan", err)
		return
	}
	n, err := s.queries.EndLease(ctx, db.EndLeaseParams{ID: id, EndDate: end})
	if err != nil {
		s.internalError(c, "akhiri sewa", err)
		return
	}
	if n == 0 {
		respondLeaseNotFound(c)
		return
	}
	if err := s.queries.CancelInvoicesAfterLease(ctx, id); err != nil {
		s.log.Error("batalkan tagihan setelah sewa berakhir", "lease_id", id, "error", err)
	}
	s.logActivity(c, "end", "lease", id, end.Time.Format(time.DateOnly))
	c.Status(http.StatusNoContent)
}

func respondLeaseNotFound(c *gin.Context) {
	respondError(c, http.StatusNotFound, "lease_not_found", "Sewa yang masih berjalan ini tidak ditemukan.")
}
