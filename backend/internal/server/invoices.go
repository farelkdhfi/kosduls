package server

import (
	"context"
	"errors"
	"net/http"
	"slices"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"kosduls/backend/internal/db"
)

const invoicesPerPage = 20

var invoiceStatuses = []string{"belum_bayar", "sebagian", "menunggu", "telat", "lunas", "dibatalkan"}

type invoiceJSON struct {
	ID     int64  `json:"id"`
	Period string `json:"period"`
	// Kosong untuk tagihan sewa bulanan.
	Description      string        `json:"description"`
	Amount           int64         `json:"amount"`
	Paid             int64         `json:"paid"`
	Remaining        int64         `json:"remaining"`
	DueDate          string        `json:"due_date"`
	Status           string        `json:"status"`
	TenantID         int64         `json:"tenant_id"`
	TenantName       string        `json:"tenant_name"`
	TenantPhone      string        `json:"tenant_phone"`
	TenantHasAccount bool          `json:"tenant_has_account"`
	UnitName         string        `json:"unit_name"`
	PropertyName     string        `json:"property_name"`
	Payments         []paymentJSON `json:"payments"`
}

// invoicesJSON melengkapi tagihan dengan riwayat pembayarannya.
func (s *Server) invoicesJSON(ctx context.Context, rows []db.InvoiceOverview) ([]invoiceJSON, error) {
	ids := make([]int64, len(rows))
	for i, o := range rows {
		ids[i] = o.ID
	}
	payments, err := s.queries.ListInvoicePayments(ctx, ids)
	if err != nil {
		return nil, err
	}
	byInvoice := map[int64][]paymentJSON{}
	for _, p := range payments {
		byInvoice[p.InvoiceID] = append(byInvoice[p.InvoiceID], paymentJSON{
			ID: p.ID, Method: p.Method, Status: p.Status, Amount: p.Amount, Note: p.Note, PaidOn: p.PaidOn.Time.Format(time.DateOnly),
			RejectReason: textPtr(p.RejectReason), HasProof: p.HasProof, CreatedAt: p.CreatedAt.Time,
		})
	}
	out := make([]invoiceJSON, len(rows))
	for i, o := range rows {
		out[i] = invoiceJSON{
			ID: o.ID, Period: o.Period.Time.Format("2006-01"), Description: o.Description, Amount: o.Amount, Paid: o.Paid, Remaining: o.Remaining,
			DueDate: o.DueDate.Time.Format(time.DateOnly), Status: o.Status,
			TenantID: o.TenantID, TenantName: o.TenantName, TenantPhone: o.TenantPhone, TenantHasAccount: o.TenantHasAccount,
			UnitName: o.UnitName, PropertyName: o.PropertyName, Payments: append([]paymentJSON{}, byInvoice[o.ID]...),
		}
	}
	return out, nil
}

// generateInvoices dipanggil setiap kali data tagihan dibuka. Server bisa berhenti
// saat tidak ada pengunjung, jadi jadwal di dalam aplikasi tidak bisa diandalkan.
// Karena perintahnya aman diulang, cara ini selalu menghasilkan data terbaru.
func (s *Server) generateInvoices(ctx context.Context) error {
	return s.queries.GenerateInvoices(ctx, pgtype.Date{Time: today(), Valid: true})
}

func (s *Server) listInvoices(c *gin.Context) {
	f := checker{}
	status := c.Query("status")
	f.require(status == "" || slices.Contains(invoiceStatuses, status), "status", "Status tidak dikenal.")
	period, kind, search, page := f.month("period", c.Query("period")), f.optionalType(c.Query("type")), f.text("q", c.Query("q"), false, 100), f.page(c)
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
		PropertyType: kind, Search: pgtype.Text{String: search, Valid: search != ""},
		PageLimit: invoicesPerPage, PageOffset: int32((page - 1) * invoicesPerPage),
	})
	if err != nil {
		s.internalError(c, "ambil tagihan", err)
		return
	}
	var total int64
	invoices := make([]db.InvoiceOverview, len(rows))
	for i, r := range rows {
		total, invoices[i] = r.Total, r.InvoiceOverview
	}
	out, err := s.invoicesJSON(ctx, invoices)
	if err != nil {
		s.internalError(c, "ambil pembayaran", err)
		return
	}
	respondPage(c, out, page, invoicesPerPage, total)
}

// createInvoice menambah tagihan di luar sewa bulanan, misalnya listrik atau
// tunggakan dari sebelum memakai aplikasi.
func (s *Server) createInvoice(c *gin.Context) {
	var in struct {
		LeaseID     int64  `json:"lease_id"`
		Description string `json:"description"`
		Amount      int64  `json:"amount"`
		DueDate     string `json:"due_date"`
	}
	if !decodeJSON(c, &in) {
		return
	}
	f := checker{}
	f.require(in.LeaseID > 0, "lease_id", "Pilih penyewanya.")
	description := f.text("description", in.Description, true, 100)
	f.amount("amount", in.Amount)
	due := f.date("due_date", in.DueDate, today().AddDate(-5, 0, 0), today().AddDate(1, 0, 0), "Pilih tanggal dari lima tahun lalu sampai satu tahun ke depan.")
	if f.failed(c) {
		return
	}
	id, err := s.queries.CreateInvoice(c.Request.Context(), db.CreateInvoiceParams{LeaseID: in.LeaseID, Description: description, Amount: in.Amount, DueDate: due})
	if errors.Is(err, pgx.ErrNoRows) {
		respondLeaseNotFound(c)
		return
	}
	if err != nil {
		s.internalError(c, "tambah tagihan", err)
		return
	}
	s.logActivity(c, "create", "invoice", id, "")
	respondData(c, http.StatusCreated, gin.H{"id": id})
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
	f.amount("amount", in.Amount)
	due := f.date("due_date", in.DueDate, today().AddDate(-5, 0, 0), today().AddDate(1, 0, 0), "Pilih tanggal dari lima tahun lalu sampai satu tahun ke depan.")
	if f.failed(c) {
		return
	}
	ctx := c.Request.Context()
	n, err := s.queries.UpdateInvoice(ctx, db.UpdateInvoiceParams{ID: id, Amount: in.Amount, DueDate: due})
	if err == nil && n == 0 {
		if o, err := s.queries.GetInvoice(ctx, id); err == nil && o.Paid > in.Amount && o.Remaining > 0 {
			respondInvalid(c, map[string]string{"amount": "Tidak boleh kurang dari yang sudah dibayar, " + rupiah(o.Paid) + "."})
			return
		}
	}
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
	if err != nil && !violates(err, "invoices_cover_payments") {
		s.internalError(c, "ubah tagihan", err)
		return
	}
	if err != nil || changed == 0 {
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
	case invoice.Paid > 0:
		respondError(c, http.StatusConflict, "invoice_partly_paid", "Tagihan ini sudah dibayar sebagian. Batalkan pembayarannya dulu, atau ubah jumlah tagihannya.")
	default:
		respondError(c, http.StatusConflict, "invoice_cancelled", "Tagihan ini sudah dibatalkan.")
	}
}

func respondInvoiceNotFound(c *gin.Context) {
	respondError(c, http.StatusNotFound, "invoice_not_found", "Tagihan ini tidak ditemukan.")
}
