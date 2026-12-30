package server

import (
	"context"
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

const invoicesPerPage = 20

var invoiceStatuses = []string{"belum_bayar", "menunggu", "telat", "lunas", "dibatalkan"}

type invoiceJSON struct {
	ID           int64  `json:"id"`
	Period       string `json:"period"`
	Amount       int64  `json:"amount"`
	DueDate      string `json:"due_date"`
	Status       string `json:"status"`
	PaymentID    *int64 `json:"payment_id"`
	TenantID     int64  `json:"tenant_id"`
	TenantName   string `json:"tenant_name"`
	TenantPhone  string `json:"tenant_phone"`
	UnitName     string `json:"unit_name"`
	PropertyName string `json:"property_name"`
}

func toInvoiceJSON(o db.InvoiceOverview) invoiceJSON {
	out := invoiceJSON{
		ID: o.ID, Period: o.Period.Time.Format("2006-01"), Amount: o.Amount, DueDate: o.DueDate.Time.Format(time.DateOnly), Status: o.Status,
		TenantID: o.TenantID, TenantName: o.TenantName, TenantPhone: o.TenantPhone, UnitName: o.UnitName, PropertyName: o.PropertyName,
	}
	if o.OpenPaymentID != 0 {
		out.PaymentID = &o.OpenPaymentID
	}
	return out
}

// generateInvoices dipanggil setiap kali tagihan dibuka. Server gratis mati saat
// tidak ada pengunjung, jadi jadwal di dalam aplikasi tidak bisa diandalkan.
// Karena perintahnya aman diulang, cara ini selalu menghasilkan data terbaru.
func (s *Server) generateInvoices(ctx context.Context) error {
	return s.queries.GenerateInvoices(ctx, pgtype.Date{Time: today(), Valid: true})
}

func (s *Server) listInvoices(c *gin.Context) {
	f := checker{}
	status := c.Query("status")
	f.require(status == "" || slices.Contains(invoiceStatuses, status), "status", "Status tidak dikenal.")
	period := pgtype.Date{}
	if raw := c.Query("period"); raw != "" {
		t, err := time.Parse("2006-01", raw)
		f.require(err == nil, "period", "Pilih bulan.")
		period = pgtype.Date{Time: t, Valid: true}
	}
	page, err := strconv.ParseInt(c.DefaultQuery("page", "1"), 10, 64)
	f.require(err == nil && page >= 1 && page <= maxPage, "page", "Halaman tidak dikenal.")
	if f.failed(c) {
		return
	}

	ctx := c.Request.Context()
	if err := s.generateInvoices(ctx); err != nil {
		s.internalError(c, "buat tagihan", err)
		return
	}
	rows, err := s.queries.ListInvoices(ctx, db.ListInvoicesParams{
		Status: pgtype.Text{String: status, Valid: status != ""}, Period: period,
		PageLimit: invoicesPerPage, PageOffset: int32((page - 1) * invoicesPerPage),
	})
	if err != nil {
		s.internalError(c, "ambil tagihan", err)
		return
	}
	var total int64
	out := make([]invoiceJSON, len(rows))
	for i, r := range rows {
		total, out[i] = r.Total, toInvoiceJSON(r.InvoiceOverview)
	}
	respondPage(c, out, page, invoicesPerPage, total)
}

func (s *Server) updateInvoice(c *gin.Context) {
	id, ok := pathID(c)
	if !ok {
		return
	}
	var in struct {
		Amount  int64  `json:"amount"`
		DueDate string `json:"due_date"`
	}
	if !decodeJSON(c, &in) {
		return
	}
	f := checker{}
	f.require(in.Amount >= 1 && in.Amount <= maxPrice, "amount", "Isi jumlah antara Rp1 dan Rp1 miliar.")
	due := f.date("due_date", in.DueDate, today().AddDate(-1, 0, 0), today().AddDate(1, 0, 0), "Pilih tanggal paling jauh satu tahun dari sekarang.")
	if f.failed(c) {
		return
	}
	n, err := s.queries.UpdateInvoice(c.Request.Context(), db.UpdateInvoiceParams{ID: id, Amount: in.Amount, DueDate: due})
	s.finishInvoiceChange(c, id, "update", n, err)
}

func (s *Server) setInvoiceCancelled(cancelled bool) gin.HandlerFunc {
	action := map[bool]string{true: "cancel", false: "restore"}[cancelled]
	return func(c *gin.Context) {
		id, ok := pathID(c)
		if !ok {
			return
		}
		n, err := s.queries.SetInvoiceCancelled(c.Request.Context(), db.SetInvoiceCancelledParams{ID: id, IsCancelled: cancelled})
		s.finishInvoiceChange(c, id, action, n, err)
	}
}

func (s *Server) finishInvoiceChange(c *gin.Context, id int64, action string, changed int64, err error) {
	if err != nil {
		s.internalError(c, "ubah tagihan", err)
		return
	}
	if changed == 0 {
		s.explainInvoice(c, id)
		return
	}
	s.logActivity(c, action, "invoice", id, "")
	c.Status(http.StatusNoContent)
}

// explainInvoice menjawab kenapa sebuah tagihan tidak bisa diubah atau dibayar.
func (s *Server) explainInvoice(c *gin.Context, id int64) {
	invoice, err := s.queries.GetInvoice(c.Request.Context(), id)
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		respondInvoiceNotFound(c)
	case err != nil:
		s.internalError(c, "ambil tagihan", err)
	case invoice.Status == "lunas":
		respondError(c, http.StatusConflict, "invoice_paid", "Tagihan ini sudah lunas.")
	case invoice.Status == "menunggu":
		respondError(c, http.StatusConflict, "payment_pending", "Ada bukti bayar yang menunggu diperiksa untuk tagihan ini.")
	default:
		respondError(c, http.StatusConflict, "invoice_cancelled", "Tagihan ini sudah dibatalkan.")
	}
}

func respondInvoiceNotFound(c *gin.Context) {
	respondError(c, http.StatusNotFound, "invoice_not_found", "Tagihan ini tidak ditemukan.")
}
