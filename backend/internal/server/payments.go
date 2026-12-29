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

const (
	proofUploadPath = "/api/v1/tenant/invoices/:id/payments"
	paymentsPerPage = 20
)

type tenantPaymentJSON struct {
	ID           int64            `json:"id"`
	Method       db.PaymentMethod `json:"method"`
	Status       db.PaymentStatus `json:"status"`
	PaidOn       string           `json:"paid_on"`
	RejectReason *string          `json:"reject_reason"`
	HasProof     bool             `json:"has_proof"`
	CreatedAt    time.Time        `json:"created_at"`
}

func textPtr(t pgtype.Text) *string {
	if !t.Valid {
		return nil
	}
	return &t.String
}

func (s *Server) listTenantInvoices(c *gin.Context) {
	ctx, tenantID := c.Request.Context(), currentUser(c).ID
	if err := s.generateInvoices(ctx); err != nil {
		s.internalError(c, "buat tagihan", err)
		return
	}
	invoices, err := s.queries.ListTenantInvoices(ctx, tenantID)
	if err != nil {
		s.internalError(c, "ambil tagihan", err)
		return
	}
	payments, err := s.queries.ListTenantPayments(ctx, tenantID)
	if err != nil {
		s.internalError(c, "ambil pembayaran", err)
		return
	}
	byInvoice := map[int64][]tenantPaymentJSON{}
	for _, p := range payments {
		byInvoice[p.InvoiceID] = append(byInvoice[p.InvoiceID], tenantPaymentJSON{
			ID: p.ID, Method: p.Method, Status: p.Status, PaidOn: p.PaidOn.Time.Format(time.DateOnly),
			RejectReason: textPtr(p.RejectReason), HasProof: p.HasProof, CreatedAt: p.CreatedAt.Time,
		})
	}
	out := make([]gin.H, len(invoices))
	for i, o := range invoices {
		out[i] = gin.H{
			"id": o.ID, "period": o.Period.Time.Format("2006-01"), "amount": o.Amount, "due_date": o.DueDate.Time.Format(time.DateOnly),
			"status": o.Status, "unit_name": o.UnitName, "property_name": o.PropertyName,
			"payments": append([]tenantPaymentJSON{}, byInvoice[o.ID]...),
		}
	}
	respondData(c, http.StatusOK, out)
}

func (s *Server) paymentInfo(c *gin.Context) {
	set, err := s.queries.GetSettings(c.Request.Context())
	if err != nil {
		s.internalError(c, "ambil pengaturan", err)
		return
	}
	respondData(c, http.StatusOK, gin.H{
		"bank_name": set.BankName, "bank_account_number": set.BankAccountNumber, "bank_account_name": set.BankAccountName, "whatsapp": set.Whatsapp,
	})
}

func (s *Server) submitPayment(c *gin.Context) {
	id, ok := pathID(c)
	if !ok {
		return
	}
	if s.photos == nil {
		respondError(c, http.StatusServiceUnavailable, "photos_unavailable", "Penyimpanan foto belum diatur di server.")
		return
	}
	ctx, tenant := c.Request.Context(), currentUser(c)

	// Diperiksa sebelum membaca file, supaya unggahan yang pasti ditolak tidak
	// sempat dikirim ke Cloudinary.
	invoice, err := s.queries.GetInvoice(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) || err == nil && invoice.TenantID != tenant.ID {
		respondInvoiceNotFound(c)
		return
	}
	if err != nil {
		s.internalError(c, "ambil tagihan", err)
		return
	}
	if invoice.Status != "belum_bayar" && invoice.Status != "telat" {
		s.explainInvoice(c, id)
		return
	}

	image, ok := s.readImage(c, "proof")
	if !ok {
		return
	}
	f := checker{}
	paidOn := f.date("paid_on", c.PostForm("paid_on"), today().AddDate(0, -3, 0), today(), "Pilih tanggal transfer dalam tiga bulan terakhir.")
	if f.failed(c) {
		return
	}
	proofID, err := s.photos.UploadPrivate(ctx, image)
	if s.uploadFailed(c, "proof", err) {
		return
	}
	paymentID, err := s.queries.SubmitPayment(ctx, db.SubmitPaymentParams{InvoiceID: id, TenantID: tenant.ID, PaidOn: paidOn, ProofPublicID: proofID})
	if err != nil {
		s.removePrivateFile(c, proofID)
		if violates(err, "payments_one_open_per_invoice") || errors.Is(err, pgx.ErrNoRows) {
			s.explainInvoice(c, id)
			return
		}
		s.internalError(c, "simpan bukti bayar", err)
		return
	}
	s.logActivity(c, "submit", "payment", paymentID, tenant.Name)
	respondData(c, http.StatusCreated, gin.H{"id": paymentID})
}

func (s *Server) removePrivateFile(c *gin.Context, publicID string) {
	ctx, cancel := context.WithTimeout(context.WithoutCancel(c.Request.Context()), 15*time.Second)
	defer cancel()
	if err := s.photos.DeletePrivate(ctx, publicID); err != nil {
		s.log.Warn("file privat tertinggal", "public_id", publicID, "error", err)
	}
}

func (s *Server) recordCashPayment(c *gin.Context) {
	id, ok := pathID(c)
	if !ok {
		return
	}
	var in struct {
		PaidOn string `json:"paid_on"`
	}
	if !decodeJSON(c, &in) {
		return
	}
	f := checker{}
	paidOn := f.date("paid_on", in.PaidOn, today().AddDate(-1, 0, 0), today(), "Pilih tanggal dalam satu tahun terakhir.")
	if f.failed(c) {
		return
	}
	paymentID, err := s.queries.RecordCashPayment(c.Request.Context(), db.RecordCashPaymentParams{InvoiceID: id, OwnerID: currentUser(c).ID, PaidOn: paidOn})
	if violates(err, "payments_one_open_per_invoice") || errors.Is(err, pgx.ErrNoRows) {
		s.explainInvoice(c, id)
		return
	}
	if err != nil {
		s.internalError(c, "catat bayar tunai", err)
		return
	}
	s.logActivity(c, "cash", "payment", paymentID, "")
	respondData(c, http.StatusCreated, gin.H{"id": paymentID})
}

func (s *Server) listPayments(c *gin.Context) {
	f := checker{}
	status := c.Query("status")
	f.require(status == "" || slices.Contains([]string{"menunggu", "diterima", "ditolak"}, status), "status", "Status tidak dikenal.")
	page, err := strconv.ParseInt(c.DefaultQuery("page", "1"), 10, 64)
	f.require(err == nil && page >= 1 && page <= maxPage, "page", "Halaman tidak dikenal.")
	if f.failed(c) {
		return
	}
	rows, err := s.queries.ListPayments(c.Request.Context(), db.ListPaymentsParams{
		Status:    db.NullPaymentStatus{PaymentStatus: db.PaymentStatus(status), Valid: status != ""},
		PageLimit: paymentsPerPage, PageOffset: int32((page - 1) * paymentsPerPage),
	})
	if err != nil {
		s.internalError(c, "ambil pembayaran", err)
		return
	}
	var total int64
	out := make([]gin.H, len(rows))
	for i, p := range rows {
		total = p.Total
		out[i] = gin.H{
			"id": p.ID, "method": p.Method, "status": p.Status, "paid_on": p.PaidOn.Time.Format(time.DateOnly), "created_at": p.CreatedAt.Time,
			"reject_reason": textPtr(p.RejectReason), "receipt_number": textPtr(p.ReceiptNumber), "has_proof": p.HasProof,
			"period": p.Period.Time.Format("2006-01"), "amount": p.Amount, "tenant_name": p.TenantName, "tenant_phone": p.TenantPhone,
			"unit_name": p.UnitName, "property_name": p.PropertyName,
		}
	}
	respondPage(c, out, page, paymentsPerPage, total)
}

func (s *Server) acceptPayment(c *gin.Context) {
	id, ok := pathID(c)
	if !ok {
		return
	}
	n, err := s.queries.AcceptPayment(c.Request.Context(), db.AcceptPaymentParams{ID: id, OwnerID: currentUser(c).ID})
	s.finishReview(c, id, "accept", n, err)
}

func (s *Server) rejectPayment(c *gin.Context) {
	id, ok := pathID(c)
	if !ok {
		return
	}
	var in struct {
		Reason string `json:"reason"`
	}
	if !decodeJSON(c, &in) {
		return
	}
	f := checker{}
	reason := f.text("reason", in.Reason, true, 300)
	if f.failed(c) {
		return
	}
	n, err := s.queries.RejectPayment(c.Request.Context(), db.RejectPaymentParams{ID: id, OwnerID: currentUser(c).ID, Reason: reason})
	s.finishReview(c, id, "reject", n, err)
}

func (s *Server) finishReview(c *gin.Context, id int64, action string, changed int64, err error) {
	if err != nil {
		s.internalError(c, "periksa bukti bayar", err)
		return
	}
	if changed == 0 {
		respondError(c, http.StatusConflict, "already_reviewed", "Pembayaran ini tidak ada atau sudah diperiksa. Muat ulang halaman untuk melihat status terbarunya.")
		return
	}
	s.logActivity(c, action, "payment", id, "")
	c.Status(http.StatusNoContent)
}

// findOwnPayment membolehkan pemilik kos melihat semua pembayaran, sedangkan
// penyewa hanya miliknya. Pembayaran orang lain dijawab 404, bukan 403, supaya
// nomor yang ditebak tidak ketahuan ada atau tidaknya.
func (s *Server) findOwnPayment(c *gin.Context) (db.GetPaymentRow, bool) {
	id, ok := pathID(c)
	if !ok {
		return db.GetPaymentRow{}, false
	}
	user := currentUser(c)
	p, err := s.queries.GetPayment(c.Request.Context(), id)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		s.internalError(c, "ambil pembayaran", err)
		return p, false
	}
	if err != nil || user.Role != db.UserRoleOwner && p.TenantID != user.ID {
		respondError(c, http.StatusNotFound, "payment_not_found", "Pembayaran ini tidak ditemukan.")
		return p, false
	}
	return p, true
}

func (s *Server) paymentProof(c *gin.Context) {
	p, ok := s.findOwnPayment(c)
	if !ok {
		return
	}
	if !p.ProofPublicID.Valid || s.photos == nil {
		respondError(c, http.StatusNotFound, "proof_not_found", "Pembayaran ini tidak punya foto bukti.")
		return
	}
	s.sendPrivateImage(c, p.ProofPublicID.String)
}

// sendPrivateImage meneruskan gambar privat ke browser. Pastikan yang meminta
// memang berhak sebelum memanggilnya.
func (s *Server) sendPrivateImage(c *gin.Context, publicID string) {
	image, err := s.photos.FetchPrivate(c.Request.Context(), publicID)
	if err != nil {
		if clientLeft(c) {
			return
		}
		s.log.Error("ambil gambar privat", "request_id", c.GetString("request_id"), "error", err)
		respondError(c, http.StatusBadGateway, "image_unavailable", "Foto belum bisa dibuka. Coba lagi sebentar.")
		return
	}
	c.Header("Content-Disposition", "inline")
	c.Data(http.StatusOK, "image/jpeg", image)
}

func (s *Server) paymentReceipt(c *gin.Context) {
	p, ok := s.findOwnPayment(c)
	if !ok {
		return
	}
	if p.Status != db.PaymentStatusDiterima {
		respondError(c, http.StatusConflict, "receipt_unavailable", "Kwitansi baru ada setelah pembayaran diterima.")
		return
	}
	pdf, err := receiptPDF(p)
	if err != nil {
		s.internalError(c, "buat kwitansi", err)
		return
	}
	c.Header("Content-Disposition", `attachment; filename="`+p.ReceiptNumber.String+`.pdf"`)
	c.Data(http.StatusOK, "application/pdf", pdf)
}
