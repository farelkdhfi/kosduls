// Package server berisi router, middleware, dan handler HTTP.
package server

import (
	"context"
	"log/slog"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"

	"kosduls/backend/internal/config"
	"kosduls/backend/internal/db"
)

// Pinger dan db.Querier berupa interface supaya handler bisa dites tanpa database.
type Pinger interface {
	Ping(ctx context.Context) error
}

type Server struct {
	cfg     config.Config
	log     *slog.Logger
	pinger  Pinger
	queries db.Querier
	photos  PhotoStore // nil kalau Cloudinary belum diatur
}

func New(cfg config.Config, log *slog.Logger, pinger Pinger, queries db.Querier, photos PhotoStore) *Server {
	return &Server{cfg: cfg, log: log, pinger: pinger, queries: queries, photos: photos}
}

func (s *Server) Handler() http.Handler {
	r := gin.New()
	r.HandleMethodNotAllowed = true
	// Header X-Forwarded-For bisa dipalsukan pengunjung. Alamat IP yang sah
	// dibaca lewat clientIP di auth.go.
	_ = r.SetTrustedProxies(nil)
	r.Use(requestLog(s.log), recovery(s.log), secureDefaults(), s.proxyOnly(), s.sameSiteOnly())

	r.NoRoute(func(c *gin.Context) {
		respondError(c, http.StatusNotFound, "not_found", "Alamat API tidak ditemukan.")
	})
	r.NoMethod(func(c *gin.Context) {
		respondError(c, http.StatusMethodNotAllowed, "method_not_allowed", "Metode ini tidak didukung.")
	})

	v1 := r.Group("/api/v1")
	v1.GET("/health", s.health)
	v1.GET("/health/ready", s.ready)
	v1.GET("/facilities", s.listFacilities)
	v1.GET("/units", s.listUnits)
	v1.GET("/units/:slug", s.getUnit)
	v1.GET("/site", s.getSite)
	v1.POST("/inquiries", s.createInquiry)

	v1.POST("/auth/login", s.login)
	v1.POST("/auth/logout", s.logout)
	v1.GET("/auth/me", s.requireLogin(), s.me)
	v1.PUT("/auth/password", s.requireLogin(), s.changePassword)

	// Penjagaan dipasang di grup, jadi endpoint admin baru otomatis ikut terkunci.
	admin := v1.Group("/admin", s.requireRole(db.UserRoleOwner))
	admin.GET("/properties", s.listProperties)
	admin.POST("/properties", s.createProperty)
	admin.GET("/properties/:id", s.getProperty)
	admin.PUT("/properties/:id", s.updateProperty)
	admin.DELETE("/properties/:id", s.deleteProperty)
	admin.POST("/properties/:id/photos", s.uploadPropertyPhoto)
	admin.POST("/properties/:id/units", s.createUnit)
	admin.GET("/units", s.listUnitsOverview)
	admin.PUT("/units/:id", s.updateUnit)
	admin.DELETE("/units/:id", s.deleteUnit)
	admin.POST("/units/:id/photos", s.uploadUnitPhoto)
	admin.PUT("/photos/:id", s.replacePhoto)
	admin.POST("/photos/:id/cover", s.setCoverPhoto)
	admin.DELETE("/photos/:id", s.deletePhoto)
	admin.GET("/settings", s.getSettings)
	admin.PUT("/settings", s.updateSettings)
	admin.PUT("/site-images/:slot", s.saveSiteImage)
	admin.DELETE("/site-images/:slot", s.deleteSiteImage)
	admin.GET("/inquiries", s.listInquiries)
	admin.PATCH("/inquiries/:id", s.updateInquiry)
	admin.GET("/available-units", s.listAvailableUnits)
	admin.GET("/tenants", s.listTenants)
	admin.POST("/tenants", s.createTenant)
	admin.GET("/tenants/:id", s.getTenant)
	admin.PUT("/tenants/:id", s.updateTenant)
	admin.POST("/tenants/:id/reset-password", s.resetTenantPassword)
	admin.POST("/leases", s.createLease)
	admin.PUT("/leases/:id", s.updateLease)
	admin.POST("/leases/:id/end", s.endLease)
	admin.GET("/invoices", s.listInvoices)
	admin.POST("/invoices", s.createInvoice)
	admin.PUT("/invoices/:id", s.updateInvoice)
	admin.POST("/invoices/:id/cancel", s.setInvoiceCancelled(true))
	admin.POST("/invoices/:id/restore", s.setInvoiceCancelled(false))
	admin.POST("/invoices/:id/payments", s.recordPayment)
	admin.GET("/payments", s.listPayments)
	admin.POST("/payments/:id/accept", s.acceptPayment)
	admin.POST("/payments/:id/reject", s.rejectPayment)
	admin.GET("/summary", s.summary)
	admin.GET("/expenses", s.listExpenses)
	admin.POST("/expenses", s.createExpense)
	admin.PUT("/expenses/:id", s.updateExpense)
	admin.DELETE("/expenses/:id", s.deleteExpense)
	admin.GET("/reports", s.report)
	admin.GET("/reports/export", s.exportReport)
	admin.GET("/activity", s.listActivity)
	admin.GET("/complaints", s.listComplaints)
	admin.PATCH("/complaints/:id", s.updateComplaint)

	tenant := v1.Group("/tenant", s.requireRole(db.UserRoleTenant))
	tenant.GET("/invoices", s.listTenantInvoices)
	tenant.GET("/payment-info", s.paymentInfo)
	tenant.GET("/leases", s.listTenantLeases)
	tenant.GET("/complaints", s.listTenantComplaints)
	r.POST(proofUploadPath, s.requireRole(db.UserRoleTenant), s.submitPayment)
	r.POST(complaintUploadPath, s.requireRole(db.UserRoleTenant), s.createComplaint)

	// Dipakai pemilik dan penyewa. Kepemilikannya diperiksa di tiap handler.
	both := s.requireRole(db.UserRoleOwner, db.UserRoleTenant)
	v1.GET("/payments/:id/proof", both, s.paymentProof)
	v1.GET("/payments/:id/receipt", both, s.paymentReceipt)
	v1.GET("/complaints/:id/photo", both, s.complaintPhoto)
	return r
}

// health menjawab "aplikasi menyala". Tidak menyentuh database, supaya
// pengecekan rutin tidak membangunkan Neon yang sedang tidur.
func (s *Server) health(c *gin.Context) {
	respondData(c, http.StatusOK, gin.H{"status": "ok"})
}

// ready menjawab "aplikasi siap melayani", termasuk koneksi ke database.
func (s *Server) ready(c *gin.Context) {
	ctx, cancel := context.WithTimeout(c.Request.Context(), 5*time.Second)
	defer cancel()
	if err := s.pinger.Ping(ctx); err != nil {
		s.log.Error("database tidak terjangkau", "request_id", c.GetString("request_id"), "error", err)
		respondError(c, http.StatusServiceUnavailable, "database_unavailable", "Database belum bisa dihubungi.")
		return
	}
	respondData(c, http.StatusOK, gin.H{"status": "ok"})
}

func (s *Server) listFacilities(c *gin.Context) {
	items, err := s.queries.ListFacilities(c.Request.Context())
	if err != nil {
		s.internalError(c, "ambil fasilitas", err)
		return
	}
	respondData(c, http.StatusOK, items)
}

// internalError mencatat penyebab aslinya di log, tapi pengunjung hanya
// menerima pesan umum.
func (s *Server) internalError(c *gin.Context, action string, err error) {
	if clientLeft(c) {
		return
	}
	s.log.Error(action, "request_id", c.GetString("request_id"), "error", err)
	respondError(c, http.StatusInternalServerError, "internal_error", "Terjadi kesalahan di server. Coba lagi sebentar.")
}
