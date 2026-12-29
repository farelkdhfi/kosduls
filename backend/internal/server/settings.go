package server

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgtype"

	"kosduls/backend/internal/db"
)

// Tanggal 29 sampai 31 tidak ada di semua bulan, jadi jatuh tempo dibatasi 28.
const maxDueDay = 28

// getSite berisi pengaturan yang boleh dilihat pengunjung. Pengaturan lain
// seperti deposit sengaja tidak ikut.
func (s *Server) getSite(c *gin.Context) {
	set, err := s.queries.GetSettings(c.Request.Context())
	if err != nil {
		s.internalError(c, "ambil pengaturan", err)
		return
	}
	respondData(c, http.StatusOK, gin.H{"whatsapp": set.Whatsapp})
}

func (s *Server) getSettings(c *gin.Context) {
	set, err := s.queries.GetSettings(c.Request.Context())
	if err != nil {
		s.internalError(c, "ambil pengaturan", err)
		return
	}
	var dueDay *int16
	if set.DefaultDueDay.Valid {
		dueDay = &set.DefaultDueDay.Int16
	}
	respondData(c, http.StatusOK, gin.H{"whatsapp": set.Whatsapp, "default_due_day": dueDay, "default_deposit": set.DefaultDeposit})
}

func (s *Server) updateSettings(c *gin.Context) {
	var in struct {
		WhatsApp       string `json:"whatsapp"`
		DefaultDueDay  *int16 `json:"default_due_day"`
		DefaultDeposit int64  `json:"default_deposit"`
	}
	if !decodeJSON(c, &in) {
		return
	}
	f := checker{}
	if in.WhatsApp != "" {
		in.WhatsApp = f.phone("whatsapp", in.WhatsApp)
	}
	params := db.UpdateSettingsParams{Whatsapp: in.WhatsApp, DefaultDeposit: in.DefaultDeposit}
	if in.DefaultDueDay != nil {
		f.dueDay("default_due_day", *in.DefaultDueDay)
		params.DefaultDueDay = pgtype.Int2{Int16: *in.DefaultDueDay, Valid: true}
	}
	f.deposit("default_deposit", in.DefaultDeposit)
	if f.failed(c) {
		return
	}
	if err := s.queries.UpdateSettings(c.Request.Context(), params); err != nil {
		s.internalError(c, "simpan pengaturan", err)
		return
	}
	s.logActivity(c, "update", "settings", 1, "")
	c.Status(http.StatusNoContent)
}

func (f checker) dueDay(field string, day int16) {
	f.require(day >= 1 && day <= maxDueDay, field, "Pilih tanggal 1 sampai 28.")
}

func (f checker) deposit(field string, amount int64) {
	f.require(amount >= 0 && amount <= maxPrice, field, "Isi deposit antara Rp0 dan Rp1 miliar.")
}
