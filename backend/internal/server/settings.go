package server

import (
	"net/http"
	"regexp"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgtype"

	"kosduls/backend/internal/db"
)

var accountNumber = regexp.MustCompile(`^\d{5,20}$`)

// getSite berisi pengaturan yang boleh dilihat pengunjung. Pengaturan lain
// seperti deposit sengaja tidak ikut.
func (s *Server) getSite(c *gin.Context) {
	set, err := s.queries.GetSettings(c.Request.Context())
	if err != nil {
		s.internalError(c, "ambil pengaturan", err)
		return
	}
	images, err := s.siteImageURLs(c)
	if err != nil {
		s.internalError(c, "ambil gambar beranda", err)
		return
	}
	respondData(c, http.StatusOK, gin.H{"whatsapp": set.Whatsapp, "images": images})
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
	respondData(c, http.StatusOK, gin.H{
		"whatsapp": set.Whatsapp, "default_due_day": dueDay, "default_deposit": set.DefaultDeposit, "invoice_lead_days": set.InvoiceLeadDays,
		"bank_name": set.BankName, "bank_account_number": set.BankAccountNumber, "bank_account_name": set.BankAccountName,
	})
}

func (s *Server) updateSettings(c *gin.Context) {
	var in struct {
		WhatsApp       string `json:"whatsapp"`
		DefaultDueDay  *int16 `json:"default_due_day"`
		DefaultDeposit int64  `json:"default_deposit"`
		// Kosong berarti 7 hari.
		InvoiceLeadDays   *int16 `json:"invoice_lead_days"`
		BankName          string `json:"bank_name"`
		BankAccountNumber string `json:"bank_account_number"`
		BankAccountName   string `json:"bank_account_name"`
	}
	if !decodeJSON(c, &in) {
		return
	}
	f := checker{}
	if in.WhatsApp != "" {
		in.WhatsApp = f.phone("whatsapp", in.WhatsApp)
	}
	params := db.UpdateSettingsParams{
		Whatsapp: in.WhatsApp, DefaultDeposit: in.DefaultDeposit, InvoiceLeadDays: 7,
		BankName:          f.text("bank_name", in.BankName, false, 60),
		BankAccountName:   f.text("bank_account_name", in.BankAccountName, false, 100),
		BankAccountNumber: phoneFiller.Replace(strings.TrimSpace(in.BankAccountNumber)),
	}
	if in.InvoiceLeadDays != nil {
		params.InvoiceLeadDays = *in.InvoiceLeadDays
		f.require(params.InvoiceLeadDays >= 0 && params.InvoiceLeadDays <= 28, "invoice_lead_days", "Isi antara 0 dan 28 hari.")
	}
	if params.BankName+params.BankAccountName+params.BankAccountNumber != "" {
		// Rekening yang setengah terisi bisa membuat penyewa salah transfer.
		f.require(params.BankName != "", "bank_name", "Isi nama banknya juga.")
		f.require(params.BankAccountName != "", "bank_account_name", "Isi nama pemilik rekeningnya juga.")
		f.require(accountNumber.MatchString(params.BankAccountNumber), "bank_account_number", "Isi nomor rekening dengan 5 sampai 20 angka.")
	}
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
	f.require(day >= 1 && day <= 31, field, "Pilih tanggal 1 sampai 31.")
}

func (f checker) deposit(field string, amount int64) {
	f.require(amount >= 0 && amount <= maxPrice, field, "Isi deposit antara Rp0 dan Rp1 miliar.")
}
