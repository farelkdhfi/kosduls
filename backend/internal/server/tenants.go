package server

import (
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5"

	"kosduls/backend/internal/auth"
	"kosduls/backend/internal/db"
)

type leaseJSON struct {
	ID           int64   `json:"id"`
	StartDate    string  `json:"start_date"`
	EndDate      *string `json:"end_date"`
	MonthlyRent  int64   `json:"monthly_rent"`
	Deposit      int64   `json:"deposit"`
	DueDay       int16   `json:"due_day"`
	IsActive     bool    `json:"is_active"`
	UnitName     string  `json:"unit_name"`
	PropertyID   int64   `json:"property_id"`
	PropertyName string  `json:"property_name"`
}

func (s *Server) listAvailableUnits(c *gin.Context) {
	rows, err := s.queries.ListAvailableUnits(c.Request.Context())
	if err != nil {
		s.internalError(c, "ambil unit kosong", err)
		return
	}
	respondData(c, http.StatusOK, rows)
}

func (s *Server) listTenants(c *gin.Context) {
	rows, err := s.queries.ListTenants(c.Request.Context())
	if err != nil {
		s.internalError(c, "ambil penyewa", err)
		return
	}
	respondData(c, http.StatusOK, rows)
}

type tenantInput struct {
	Name  string `json:"name"`
	Email string `json:"email"`
	Phone string `json:"phone"`
}

func (in *tenantInput) check() checker {
	f := checker{}
	in.Name = f.text("name", in.Name, true, 100)
	// Nomor dan email boleh kosong. Tanpa email, penyewa hanya dicatat pemilik dan
	// tidak punya akun untuk masuk.
	if in.Phone = strings.TrimSpace(in.Phone); in.Phone != "" {
		in.Phone = f.phone("phone", in.Phone)
	}
	if in.Email = strings.TrimSpace(in.Email); in.Email != "" {
		email, ok := parseEmail(in.Email)
		f.require(ok, "email", "Isi dengan alamat email yang lengkap, atau kosongkan.")
		in.Email = email
	}
	return f
}

// createTenant membuat akun dengan password awal acak. Password itu hanya
// dikirim sekali di jawaban ini, karena yang disimpan cuma hash-nya.
func (s *Server) createTenant(c *gin.Context) {
	var in tenantInput
	if !decodeJSON(c, &in) || in.check().failed(c) {
		return
	}
	password := auth.TemporaryPassword()
	user, err := s.queries.CreateUser(c.Request.Context(), db.CreateUserParams{
		Role: db.UserRoleTenant, Name: in.Name, Email: in.Email, Phone: in.Phone,
		PasswordHash: auth.HashPassword(password), MustChangePassword: true,
	})
	if s.emailTaken(c, err) {
		return
	}
	if err != nil {
		s.internalError(c, "tambah penyewa", err)
		return
	}
	s.logActivity(c, "create", "tenant", user.ID, in.Name)
	out := gin.H{"id": user.ID, "temporary_password": nil}
	if in.Email != "" {
		out["temporary_password"] = password
	}
	respondData(c, http.StatusCreated, out)
}

func (s *Server) emailTaken(c *gin.Context, err error) bool {
	if !violates(err, "users_email_unique") {
		return false
	}
	respondInvalid(c, map[string]string{"email": "Email ini sudah dipakai akun lain."})
	return true
}

// findTenant memastikan ID-nya milik penyewa. Tanpa ini, akun pemilik bisa
// ikut diubah lewat endpoint penyewa.
func (s *Server) findTenant(c *gin.Context) (db.User, bool) {
	id, ok := pathID(c)
	if !ok {
		return db.User{}, false
	}
	tenant, err := s.queries.GetTenant(c.Request.Context(), id)
	if errors.Is(err, pgx.ErrNoRows) {
		respondError(c, http.StatusNotFound, "tenant_not_found", "Penyewa ini tidak ditemukan.")
		return db.User{}, false
	}
	if err != nil {
		s.internalError(c, "ambil penyewa", err)
		return db.User{}, false
	}
	return tenant, true
}

func (s *Server) getTenant(c *gin.Context) {
	tenant, ok := s.findTenant(c)
	if !ok {
		return
	}
	rows, err := s.queries.ListTenantLeases(c.Request.Context(), tenant.ID)
	if err != nil {
		s.internalError(c, "ambil riwayat sewa", err)
		return
	}
	leases := make([]leaseJSON, len(rows))
	for i, l := range rows {
		leases[i] = leaseJSON{
			ID: l.ID, StartDate: l.StartDate.Time.Format(time.DateOnly), MonthlyRent: l.MonthlyRent, Deposit: l.Deposit, DueDay: l.DueDay,
			IsActive: l.IsActive, UnitName: l.UnitName, PropertyID: l.PropertyID, PropertyName: l.PropertyName,
		}
		if l.EndDate.Valid {
			end := l.EndDate.Time.Format(time.DateOnly)
			leases[i].EndDate = &end
		}
	}
	respondData(c, http.StatusOK, gin.H{
		"id": tenant.ID, "name": tenant.Name, "email": tenant.Email, "phone": tenant.Phone, "is_active": tenant.IsActive,
		// Selama password awal belum diganti, penyewa berarti belum pernah masuk.
		"has_logged_in": tenant.Email != "" && !tenant.MustChangePassword, "leases": leases,
	})
}

func (s *Server) updateTenant(c *gin.Context) {
	tenant, ok := s.findTenant(c)
	if !ok {
		return
	}
	var in struct {
		tenantInput
		IsActive bool `json:"is_active"`
	}
	if !decodeJSON(c, &in) || in.check().failed(c) {
		return
	}
	_, err := s.queries.UpdateTenant(c.Request.Context(), db.UpdateTenantParams{ID: tenant.ID, Name: in.Name, Email: in.Email, Phone: in.Phone, IsActive: in.IsActive})
	if s.emailTaken(c, err) {
		return
	}
	if err != nil {
		s.internalError(c, "ubah penyewa", err)
		return
	}
	s.logActivity(c, "update", "tenant", tenant.ID, in.Name)
	c.Status(http.StatusNoContent)
}

func (s *Server) resetTenantPassword(c *gin.Context) {
	tenant, ok := s.findTenant(c)
	if !ok {
		return
	}
	if tenant.Email == "" {
		respondError(c, http.StatusConflict, "no_account", "Penyewa ini belum punya akun. Isi emailnya dulu.")
		return
	}
	password := auth.TemporaryPassword()
	err := s.queries.SetPassword(c.Request.Context(), db.SetPasswordParams{
		UserID: tenant.ID, PasswordHash: auth.HashPassword(password), MustChangePassword: true,
	})
	if err != nil {
		s.internalError(c, "reset password", err)
		return
	}
	s.logActivity(c, "reset_password", "tenant", tenant.ID, tenant.Name)
	respondData(c, http.StatusOK, gin.H{"temporary_password": password})
}
