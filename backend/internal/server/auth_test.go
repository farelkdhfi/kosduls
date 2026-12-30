package server

import (
	"context"
	"encoding/json"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5"

	"kosduls/backend/internal/auth"
	"kosduls/backend/internal/config"
	"kosduls/backend/internal/db"
)

const (
	goodPassword = "kunci rumah 77"
	testSecret   = "0123456789abcdef0123456789abcdef"
)

// memoryStore meniru database secukupnya untuk alur login.
type memoryStore struct {
	db.Querier
	users    map[string]db.User
	sessions map[string]int64
	attempts map[int64]db.AddLoginAttemptParams
	nextID   int64
}

func newStore() *memoryStore {
	s := &memoryStore{users: map[string]db.User{}, sessions: map[string]int64{}, attempts: map[int64]db.AddLoginAttemptParams{}}
	hash := auth.HashPassword(goodPassword)
	s.users["pemilik@contoh.id"] = db.User{ID: 1, Role: db.UserRoleOwner, Email: "pemilik@contoh.id", PasswordHash: hash, IsActive: true}
	s.users["penyewa@contoh.id"] = db.User{ID: 2, Role: db.UserRoleTenant, Email: "penyewa@contoh.id", PasswordHash: hash, IsActive: true, MustChangePassword: true}
	s.users["nonaktif@contoh.id"] = db.User{ID: 3, Role: db.UserRoleTenant, Email: "nonaktif@contoh.id", PasswordHash: hash}
	return s
}

func (s *memoryStore) GetUserByEmail(_ context.Context, email string) (db.User, error) {
	if u, ok := s.users[email]; ok {
		return u, nil
	}
	return db.User{}, pgx.ErrNoRows
}

func (s *memoryStore) CreateSession(_ context.Context, p db.CreateSessionParams) error {
	s.sessions[string(p.TokenHash)] = p.UserID
	return nil
}

func (s *memoryStore) GetSessionUser(_ context.Context, hash []byte) (db.User, error) {
	id, ok := s.sessions[string(hash)]
	for _, u := range s.users {
		if ok && u.ID == id && u.IsActive {
			return u, nil
		}
	}
	return db.User{}, pgx.ErrNoRows
}

func (s *memoryStore) DeleteSession(_ context.Context, hash []byte) error {
	delete(s.sessions, string(hash))
	return nil
}

func (s *memoryStore) SetPassword(_ context.Context, p db.SetPasswordParams) error {
	for email, u := range s.users {
		if u.ID == p.UserID {
			u.PasswordHash, u.MustChangePassword = p.PasswordHash, p.MustChangePassword
			s.users[email] = u
		}
	}
	for hash, id := range s.sessions {
		if id == p.UserID {
			delete(s.sessions, hash)
		}
	}
	return nil
}

func (s *memoryStore) AddLoginAttempt(_ context.Context, p db.AddLoginAttemptParams) (int64, error) {
	s.nextID++
	s.attempts[s.nextID] = p
	return s.nextID, nil
}

func (s *memoryStore) DeleteLoginAttempt(_ context.Context, id int64) error {
	delete(s.attempts, id)
	return nil
}

func (s *memoryStore) CountLoginAttempts(_ context.Context, p db.CountLoginAttemptsParams) (n db.CountLoginAttemptsRow, _ error) {
	for _, a := range s.attempts {
		if a.Email == p.Email && a.Ip == p.Ip {
			n.ByEmailAndIp++
		}
		if a.Ip == p.Ip {
			n.ByIp++
		}
		if a.Email == p.Email {
			n.ByEmail++
		}
	}
	return n, nil
}

func (s *memoryStore) ClearLoginAttempts(_ context.Context, p db.ClearLoginAttemptsParams) error {
	for id, a := range s.attempts {
		if a.Email == p.Email && a.Ip == p.Ip {
			delete(s.attempts, id)
		}
	}
	return nil
}

func (s *memoryStore) DeleteExpiredAuthData(context.Context) error { return nil }

type client struct {
	t       *testing.T
	handler http.Handler
	cookie  *http.Cookie
	headers map[string]string
}

func newClient(t *testing.T, cfg config.Config, store db.Querier) *client {
	gin.SetMode(gin.TestMode)
	return &client{t: t, handler: New(cfg, slog.New(slog.DiscardHandler), fakePinger{}, store, nil).Handler(), headers: map[string]string{}}
}

func (c *client) do(method, path, body string) (int, string, *httptest.ResponseRecorder) {
	c.t.Helper()
	req := httptest.NewRequest(method, "/api/v1"+path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	for k, v := range c.headers {
		req.Header.Set(k, v)
	}
	if c.cookie != nil {
		req.AddCookie(c.cookie)
	}
	rec := httptest.NewRecorder()
	c.handler.ServeHTTP(rec, req)
	for _, ck := range rec.Result().Cookies() {
		c.cookie = ck
		if ck.MaxAge < 0 {
			c.cookie = nil
		}
	}
	var out errorBody
	_ = json.Unmarshal(rec.Body.Bytes(), &out)
	return rec.Code, out.Error.Code, rec
}

func (c *client) want(status int, code, method, path, body string) *httptest.ResponseRecorder {
	c.t.Helper()
	gotStatus, gotCode, rec := c.do(method, path, body)
	if gotStatus != status || gotCode != code {
		c.t.Fatalf("%s %s = %d %q, seharusnya %d %q. Isi: %s", method, path, gotStatus, gotCode, status, code, rec.Body)
	}
	return rec
}

func credentials(email, password string) string {
	b, _ := json.Marshal(map[string]string{"email": email, "password": password})
	return string(b)
}

func TestLoginAndLogout(t *testing.T) {
	c := newClient(t, config.Config{}, newStore())
	c.want(401, "not_logged_in", "GET", "/auth/me", "")
	c.want(200, "", "POST", "/auth/login", credentials("  Pemilik@Contoh.id ", goodPassword))
	if !c.cookie.HttpOnly || c.cookie.SameSite != http.SameSiteLaxMode || c.cookie.Path != "/" {
		t.Errorf("cookie kurang aman: %+v", c.cookie)
	}
	rec := c.want(200, "", "GET", "/auth/me", "")
	if strings.Contains(rec.Body.String(), "argon2") || strings.Contains(rec.Body.String(), "hash") {
		t.Error("hash password ikut terkirim")
	}

	stolen := c.cookie
	c.want(204, "", "POST", "/auth/logout", "")
	c.cookie = stolen
	c.want(401, "not_logged_in", "GET", "/auth/me", "")
}

func TestLoginFailuresLookTheSame(t *testing.T) {
	c := newClient(t, config.Config{}, newStore())
	bodies := map[string]bool{}
	for _, cred := range []string{
		credentials("pemilik@contoh.id", "salah semua"),
		credentials("tidakada@contoh.id", goodPassword),
		credentials("nonaktif@contoh.id", goodPassword),
	} {
		bodies[c.want(401, "invalid_credentials", "POST", "/auth/login", cred).Body.String()] = true
	}
	if len(bodies) != 1 {
		t.Errorf("jawaban berbeda-beda: %v", bodies)
	}
}

func TestLoginRejectsBadInput(t *testing.T) {
	c := newClient(t, config.Config{}, newStore())
	c.want(422, "invalid_input", "POST", "/auth/login", credentials("bukan-email", "x"))
	c.want(422, "invalid_input", "POST", "/auth/login", credentials("Nama <a@b.id>", "x"))
	c.want(400, "invalid_json", "POST", "/auth/login", `{"email":`)
	c.want(400, "invalid_json", "POST", "/auth/login", `{"email":"a@b.id","password":"x","role":"owner"}`)
	c.want(400, "invalid_json", "POST", "/auth/login", `{} {}`)
	c.want(413, "body_too_large", "POST", "/auth/login", `{"email":"`+strings.Repeat("a", maxBodyBytes)+`"}`)
	c.headers["Content-Type"] = "text/plain"
	c.want(415, "unsupported_media_type", "POST", "/auth/login", credentials("a@b.id", "x"))
}

func TestLoginIsRateLimited(t *testing.T) {
	store := newStore()
	c := newClient(t, config.Config{ProxySecret: testSecret}, store)
	c.headers[proxySecretHeader] = testSecret
	c.headers[clientIPHeader] = "203.0.113.7"

	for range maxPerEmailAndIP {
		c.want(401, "invalid_credentials", "POST", "/auth/login", credentials("pemilik@contoh.id", "salah semua"))
	}
	// Password yang benar pun ditolak selama masa tunggu.
	for range 3 {
		rec := c.want(429, "too_many_attempts", "POST", "/auth/login", credentials("pemilik@contoh.id", goodPassword))
		if rec.Header().Get("Retry-After") != "900" {
			t.Fatal("Retry-After tidak ada")
		}
	}
	if len(store.attempts) != maxPerEmailAndIP {
		t.Errorf("percobaan yang ditolak ikut dihitung: %d", len(store.attempts))
	}
	// Pemilik yang asli tetap bisa masuk dari jaringan lain.
	c.headers[clientIPHeader] = "198.51.100.9"
	c.want(200, "", "POST", "/auth/login", credentials("pemilik@contoh.id", goodPassword))
	if len(store.attempts) != maxPerEmailAndIP {
		t.Errorf("login yang berhasil meninggalkan catatan: %d", len(store.attempts))
	}
}

func TestManyEmailsFromOneIPAreLimited(t *testing.T) {
	c := newClient(t, config.Config{}, newStore())
	for i := range maxPerIP {
		c.want(401, "invalid_credentials", "POST", "/auth/login", credentials(string(rune('a'+i))+"@contoh.id", "x"))
	}
	c.want(429, "too_many_attempts", "POST", "/auth/login", credentials("pemilik@contoh.id", goodPassword))
}

func TestChangePassword(t *testing.T) {
	store := newStore()
	phone := newClient(t, config.Config{}, store)
	phone.want(200, "", "POST", "/auth/login", credentials("penyewa@contoh.id", goodPassword))
	laptop := newClient(t, config.Config{}, store)
	laptop.want(200, "", "POST", "/auth/login", credentials("penyewa@contoh.id", goodPassword))

	change := func(current, next string) string {
		b, _ := json.Marshal(map[string]string{"current_password": current, "new_password": next})
		return string(b)
	}
	laptop.want(422, "invalid_input", "PUT", "/auth/password", change(goodPassword, "pendek"))
	laptop.want(422, "invalid_input", "PUT", "/auth/password", change(goodPassword, goodPassword))
	laptop.want(422, "invalid_input", "PUT", "/auth/password", change("salah semua", "password baru 1"))

	before := laptop.cookie.Value
	laptop.want(200, "", "PUT", "/auth/password", change(goodPassword, "password baru 1"))
	if laptop.cookie.Value == before {
		t.Error("token sesi tidak diganti")
	}
	laptop.want(200, "", "GET", "/auth/me", "")
	phone.want(401, "not_logged_in", "GET", "/auth/me", "")
	phone.want(401, "invalid_credentials", "POST", "/auth/login", credentials("penyewa@contoh.id", goodPassword))
	if store.users["penyewa@contoh.id"].MustChangePassword {
		t.Error("tanda wajib ganti password belum hilang")
	}
}

func TestCrossSiteRequestsAreRejected(t *testing.T) {
	c := newClient(t, config.Config{PublicOrigin: "https://kosduls.com"}, newStore())
	body := credentials("pemilik@contoh.id", goodPassword)

	c.headers["Sec-Fetch-Site"] = "cross-site"
	c.want(403, "cross_site_request", "POST", "/auth/login", body)
	delete(c.headers, "Sec-Fetch-Site")
	c.headers["Origin"] = "https://jahat.example"
	c.want(403, "cross_site_request", "POST", "/auth/login", body)
	c.headers["Origin"] = "https://kosduls.com"
	c.want(200, "", "POST", "/auth/login", body)
}

func TestProductionOnlyAcceptsTheProxy(t *testing.T) {
	c := newClient(t, config.Config{Env: "production", PublicOrigin: "https://kosduls.com", ProxySecret: testSecret}, newStore())
	c.want(200, "", "GET", "/health", "")
	c.want(403, "direct_access", "GET", "/auth/me", "")
	c.headers[proxySecretHeader] = "tebakan"
	c.want(403, "direct_access", "GET", "/auth/me", "")
	c.headers[proxySecretHeader] = testSecret
	c.want(401, "not_logged_in", "GET", "/auth/me", "")
}

func TestProductionCookie(t *testing.T) {
	c := newClient(t, config.Config{Env: "production", PublicOrigin: "https://kosduls.com", ProxySecret: testSecret}, newStore())
	c.headers[proxySecretHeader] = testSecret
	c.want(200, "", "POST", "/auth/login", credentials("pemilik@contoh.id", goodPassword))
	if c.cookie.Name != "__Host-kosduls_session" || !c.cookie.Secure || c.cookie.Domain != "" {
		t.Errorf("cookie production salah: %+v", c.cookie)
	}
}

func TestRequireRole(t *testing.T) {
	gin.SetMode(gin.TestMode)
	store := newStore()
	s := New(config.Config{}, slog.New(slog.DiscardHandler), fakePinger{}, store, nil)
	r := gin.New()
	r.GET("/admin", s.requireRole(db.UserRoleOwner), func(c *gin.Context) { c.Status(http.StatusOK) })
	r.GET("/tenant", s.requireRole(db.UserRoleTenant), func(c *gin.Context) { c.Status(http.StatusOK) })
	tokens := map[string]string{}
	for name, id := range map[string]int64{"owner": 1, "tenant": 2, "nonaktif": 3} {
		token, hash := auth.NewToken()
		tokens[name], store.sessions[string(hash)] = token, id
	}

	for _, tt := range []struct {
		who, path string
		status    int
		code      string
	}{
		{"", "/admin", 401, "not_logged_in"},
		{"palsu", "/admin", 401, "not_logged_in"},
		{"nonaktif", "/tenant", 401, "not_logged_in"},
		{"owner", "/admin", 200, ""},
		{"owner", "/tenant", 403, "forbidden"},
		{"tenant", "/admin", 403, "forbidden"},
		{"tenant", "/tenant", 403, "password_change_required"},
	} {
		req := httptest.NewRequest("GET", tt.path, http.NoBody)
		if tt.who != "" {
			req.AddCookie(&http.Cookie{Name: "kosduls_session", Value: tokens[tt.who] + map[bool]string{true: "palsu"}[tt.who == "palsu"]})
		}
		rec := httptest.NewRecorder()
		r.ServeHTTP(rec, req)
		var body errorBody
		_ = json.Unmarshal(rec.Body.Bytes(), &body)
		if rec.Code != tt.status || body.Error.Code != tt.code {
			t.Errorf("%q ke %s = %d %q, seharusnya %d %q", tt.who, tt.path, rec.Code, body.Error.Code, tt.status, tt.code)
		}
	}
}

func TestClientIP(t *testing.T) {
	for _, tt := range []struct{ name, secret, header, want string }{
		{"dari worker", testSecret, "203.0.113.7", "203.0.113.7"},
		{"IPv6 dihitung per blok", testSecret, "2001:db8:1:2:3:4:5:6", "2001:db8:1:2::"},
		{"tanpa rahasia tidak dipercaya", "", "203.0.113.7", "192.0.2.1"},
		{"rahasia salah tidak dipercaya", "tebakan", "203.0.113.7", "192.0.2.1"},
		{"isi rusak", testSecret, "bukan ip", "0.0.0.0"},
	} {
		c, _ := gin.CreateTestContext(httptest.NewRecorder())
		c.Request = httptest.NewRequest("GET", "/", http.NoBody) // RemoteAddr bawaan 192.0.2.1
		c.Request.Header.Set(proxySecretHeader, tt.secret)
		c.Request.Header.Set(clientIPHeader, tt.header)
		s := &Server{cfg: config.Config{ProxySecret: testSecret}}
		if got := s.clientIP(c); got != netip.MustParseAddr(tt.want) {
			t.Errorf("%s: %v, seharusnya %s", tt.name, got, tt.want)
		}
	}
}
