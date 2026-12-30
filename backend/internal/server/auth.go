package server

import (
	"crypto/subtle"
	"errors"
	"net/http"
	"net/netip"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"kosduls/backend/internal/auth"
	"kosduls/backend/internal/db"
)

const (
	sessionLifetime = 7 * 24 * time.Hour

	// Batas percobaan yang gagal dalam 15 menit. Pasangan email dan IP dibatasi
	// paling ketat. Batas per email dibuat longgar supaya orang iseng tidak
	// mudah mengunci akun pemilik dari komputer lain.
	attemptWindow     = 15 * time.Minute
	maxPerEmailAndIP  = 5
	maxPerIP          = 20
	maxPerEmail       = 50
	clientIPHeader    = "X-Kosduls-Client-IP"
	proxySecretHeader = "X-Kosduls-Proxy-Secret"

	userKey = "user"
)

type userJSON struct {
	ID                 int64       `json:"id"`
	Name               string      `json:"name"`
	Email              string      `json:"email"`
	Role               db.UserRole `json:"role"`
	MustChangePassword bool        `json:"must_change_password"`
}

func toUserJSON(u db.User) userJSON {
	return userJSON{ID: u.ID, Name: u.Name, Email: u.Email, Role: u.Role, MustChangePassword: u.MustChangePassword}
}

func (s *Server) login(c *gin.Context) {
	var in struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if !decodeJSON(c, &in) {
		return
	}
	fields := map[string]string{}
	email, ok := parseEmail(in.Email)
	if !ok {
		fields["email"] = "Isi dengan alamat email yang lengkap."
	}
	if in.Password == "" {
		fields["password"] = "Isi password."
	} else if len(in.Password) > 4*auth.MaxPasswordLength {
		fields["password"] = "Password terlalu panjang."
	}
	if len(fields) > 0 {
		respondInvalid(c, fields)
		return
	}

	if !s.allowAttempt(c, email) {
		return
	}

	ctx := c.Request.Context()
	user, err := s.queries.GetUserByEmail(ctx, email)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		s.internalError(c, "cari akun", err)
		return
	}
	var valid bool
	if err != nil {
		valid = auth.CheckNobody(in.Password)
	} else {
		valid = auth.CheckPassword(in.Password, user.PasswordHash) && user.IsActive
	}
	if !valid {
		// Satu pesan untuk semua penyebab, supaya tidak bisa dipakai mencari
		// tahu email mana yang terdaftar.
		respondError(c, http.StatusUnauthorized, "invalid_credentials", "Email atau password salah.")
		return
	}

	if !s.startSession(c, user.ID) {
		return
	}
	s.clearAttempts(c, email)
	if err := s.queries.DeleteExpiredAuthData(ctx); err != nil {
		s.log.Warn("bersihkan sesi lama", "error", err)
	}
	respondData(c, http.StatusOK, toUserJSON(user))
}

func (s *Server) logout(c *gin.Context) {
	if token, err := c.Cookie(s.cookieName()); err == nil && token != "" {
		if err := s.queries.DeleteSession(c.Request.Context(), auth.HashToken(token)); err != nil {
			s.internalError(c, "hapus sesi", err)
			return
		}
	}
	s.setCookie(c, "", -1)
	c.Status(http.StatusNoContent)
}

func (s *Server) me(c *gin.Context) {
	respondData(c, http.StatusOK, toUserJSON(currentUser(c)))
}

func (s *Server) changePassword(c *gin.Context) {
	var in struct {
		Current string `json:"current_password"`
		New     string `json:"new_password"`
	}
	if !decodeJSON(c, &in) {
		return
	}
	fields := map[string]string{}
	if in.Current == "" {
		fields["current_password"] = "Isi password yang sekarang."
	}
	if problem := auth.PasswordProblem(in.New); problem != "" {
		fields["new_password"] = problem
	} else if in.New == in.Current {
		fields["new_password"] = "Password baru harus berbeda dari yang sekarang."
	}
	if len(fields) > 0 {
		respondInvalid(c, fields)
		return
	}

	// Dibatasi seperti login, supaya sesi yang dicuri tidak bisa dipakai
	// menebak password.
	user := currentUser(c)
	email := strings.ToLower(user.Email)
	if !s.allowAttempt(c, email) {
		return
	}
	if !auth.CheckPassword(in.Current, user.PasswordHash) {
		respondInvalid(c, map[string]string{"current_password": "Password yang sekarang salah."})
		return
	}
	s.clearAttempts(c, email)

	err := s.queries.SetPassword(c.Request.Context(), db.SetPasswordParams{UserID: user.ID, PasswordHash: auth.HashPassword(in.New)})
	if err != nil {
		s.internalError(c, "ganti password", err)
		return
	}
	// Semua sesi sudah dihapus. Perangkat ini langsung mendapat sesi baru.
	if !s.startSession(c, user.ID) {
		return
	}
	user.MustChangePassword = false
	respondData(c, http.StatusOK, toUserJSON(user))
}

// allowAttempt mencatat percobaan dulu, baru menghitung. Urutan ini membuat
// ratusan permintaan yang datang bersamaan tetap ikut terhitung.
func (s *Server) allowAttempt(c *gin.Context, email string) bool {
	ctx, ip := c.Request.Context(), s.clientIP(c)
	id, err := s.queries.AddLoginAttempt(ctx, db.AddLoginAttemptParams{Email: email, Ip: ip})
	if err != nil {
		s.internalError(c, "catat percobaan login", err)
		return false
	}
	n, err := s.queries.CountLoginAttempts(ctx, db.CountLoginAttemptsParams{Email: email, Ip: ip})
	if err != nil {
		s.internalError(c, "hitung percobaan login", err)
		return false
	}
	if n.ByEmailAndIp <= maxPerEmailAndIP && n.ByIp <= maxPerIP && n.ByEmail <= maxPerEmail {
		return true
	}
	// Percobaan yang ditolak tidak ikut dihitung, supaya masa tunggunya tidak
	// bertambah terus setiap kali tombol ditekan.
	if err := s.queries.DeleteLoginAttempt(ctx, id); err != nil {
		s.log.Warn("hapus percobaan login", "error", err)
	}
	s.log.Warn("percobaan login dibatasi", "request_id", c.GetString("request_id"), "ip", ip.String())
	c.Header("Retry-After", strconv.Itoa(int(attemptWindow.Seconds())))
	respondError(c, http.StatusTooManyRequests, "too_many_attempts", "Terlalu banyak percobaan. Coba lagi dalam 15 menit.")
	return false
}

func (s *Server) clearAttempts(c *gin.Context, email string) {
	err := s.queries.ClearLoginAttempts(c.Request.Context(), db.ClearLoginAttemptsParams{Email: email, Ip: s.clientIP(c)})
	if err != nil {
		s.log.Warn("bersihkan percobaan login", "error", err)
	}
}

func (s *Server) startSession(c *gin.Context, userID int64) bool {
	token, hash := auth.NewToken()
	err := s.queries.CreateSession(c.Request.Context(), db.CreateSessionParams{
		TokenHash: hash,
		UserID:    userID,
		ExpiresAt: pgtype.Timestamptz{Time: time.Now().Add(sessionLifetime), Valid: true},
	})
	if err != nil {
		s.internalError(c, "buat sesi", err)
		return false
	}
	s.setCookie(c, token, int(sessionLifetime.Seconds()))
	return true
}

// Awalan __Host- membuat browser menolak cookie ini kecuali lewat HTTPS dan
// untuk domain ini saja. Saat development belum ada HTTPS, jadi tidak dipakai.
func (s *Server) cookieName() string {
	if s.cfg.IsProduction() {
		return "__Host-kosduls_session"
	}
	return "kosduls_session"
}

func (s *Server) setCookie(c *gin.Context, value string, maxAge int) {
	http.SetCookie(c.Writer, &http.Cookie{
		Name: s.cookieName(), Value: value, Path: "/", MaxAge: maxAge,
		HttpOnly: true, Secure: s.cfg.IsProduction(), SameSite: http.SameSiteLaxMode,
	})
}

func currentUser(c *gin.Context) db.User { return c.MustGet(userKey).(db.User) }

// requireLogin memastikan ada sesi yang masih berlaku, untuk peran apa pun.
func (s *Server) requireLogin() gin.HandlerFunc {
	return func(c *gin.Context) {
		token, err := c.Cookie(s.cookieName())
		if err != nil || token == "" {
			respondError(c, http.StatusUnauthorized, "not_logged_in", "Masuk dulu untuk melanjutkan.")
			return
		}
		user, err := s.queries.GetSessionUser(c.Request.Context(), auth.HashToken(token))
		if errors.Is(err, pgx.ErrNoRows) {
			s.setCookie(c, "", -1)
			respondError(c, http.StatusUnauthorized, "not_logged_in", "Sesi sudah berakhir. Masuk lagi untuk melanjutkan.")
			return
		}
		if err != nil {
			s.internalError(c, "baca sesi", err)
			return
		}
		c.Set(userKey, user)
	}
}

// requireRole dipasang di grup /admin, dan nanti di /tenant. Akun yang masih
// memakai password awal harus menggantinya dulu.
func (s *Server) requireRole(roles ...db.UserRole) gin.HandlerFunc {
	login := s.requireLogin()
	return func(c *gin.Context) {
		login(c)
		if c.IsAborted() {
			return
		}
		user := currentUser(c)
		if !slices.Contains(roles, user.Role) {
			respondError(c, http.StatusForbidden, "forbidden", "Akun ini tidak punya akses ke halaman tersebut.")
			return
		}
		if user.MustChangePassword {
			respondError(c, http.StatusForbidden, "password_change_required", "Ganti password awal dulu untuk melanjutkan.")
		}
	}
}

// sameSiteOnly menolak permintaan pengubah data yang dikirim dari website lain
// (CSRF). Ini lapisan kedua setelah SameSite di cookie.
func (s *Server) sameSiteOnly() gin.HandlerFunc {
	protection := http.NewCrossOriginProtection()
	if s.cfg.PublicOrigin != "" {
		if err := protection.AddTrustedOrigin(s.cfg.PublicOrigin); err != nil {
			panic("PUBLIC_ORIGIN tidak valid: " + err.Error())
		}
	}
	return func(c *gin.Context) {
		if err := protection.Check(c.Request); err != nil {
			respondError(c, http.StatusForbidden, "cross_site_request", "Permintaan dari website lain ditolak.")
		}
	}
}

func (s *Server) fromProxy(c *gin.Context) bool {
	secret := c.GetHeader(proxySecretHeader)
	return s.cfg.ProxySecret != "" && subtle.ConstantTimeCompare([]byte(secret), []byte(s.cfg.ProxySecret)) == 1
}

// proxyOnly menolak permintaan yang langsung ke alamat backend tanpa lewat
// worker. Kalau PROXY_SECRET di worker lupa diisi, ini juga membuatnya langsung
// ketahuan. Tanpa ini, semua pengunjung terhitung sebagai satu alamat IP dan
// ikut kena batas percobaan orang lain.
func (s *Server) proxyOnly() gin.HandlerFunc {
	return func(c *gin.Context) {
		if s.cfg.IsProduction() && !s.fromProxy(c) && !strings.HasPrefix(c.FullPath(), "/api/v1/health") {
			respondError(c, http.StatusForbidden, "direct_access", "Buka lewat alamat website.")
		}
	}
}

// clientIP hanya percaya alamat IP dari worker Cloudflare, yang dibuktikan dengan
// rahasia bersama. Selain itu, dipakai alamat koneksi langsungnya.
func (s *Server) clientIP(c *gin.Context) netip.Addr {
	raw := c.RemoteIP()
	if s.fromProxy(c) {
		raw = c.GetHeader(clientIPHeader)
	}
	addr, err := netip.ParseAddr(raw)
	if err != nil {
		return netip.IPv4Unspecified()
	}
	addr = addr.Unmap().WithZone("")
	if addr.Is6() {
		// Satu pelanggan internet biasanya mendapat satu blok /64 penuh, jadi
		// seluruh blok dihitung sebagai satu alamat.
		return netip.PrefixFrom(addr, 64).Masked().Addr()
	}
	return addr
}
