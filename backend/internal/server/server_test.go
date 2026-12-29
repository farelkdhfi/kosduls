package server

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"

	"kosduls/backend/internal/config"
	"kosduls/backend/internal/db"
)

type fakePinger struct{ err error }

func (f fakePinger) Ping(context.Context) error { return f.err }

// Interface di-embed supaya tes hanya perlu mengisi method yang dipakai.
type fakeQueries struct {
	db.Querier
	facilities func() ([]db.Facility, error)
}

func (f fakeQueries) ListFacilities(context.Context) ([]db.Facility, error) { return f.facilities() }

func TestRoutes(t *testing.T) {
	gin.SetMode(gin.TestMode)
	ok := func() ([]db.Facility, error) { return []db.Facility{{ID: 1, Slug: "ac", Name: "AC"}}, nil }
	fail := func() ([]db.Facility, error) { return nil, errors.New("rahasia: koneksi putus") }
	boom := func() ([]db.Facility, error) { panic("boom") }

	tests := []struct {
		name, method, path string
		pingErr            error
		facilities         func() ([]db.Facility, error)
		wantStatus         int
		wantCode           string
	}{
		{"health tetap ok saat database mati", "GET", "/api/v1/health", errors.New("mati"), ok, 200, ""},
		{"ready", "GET", "/api/v1/health/ready", nil, ok, 200, ""},
		{"ready saat database mati", "GET", "/api/v1/health/ready", errors.New("mati"), ok, 503, "database_unavailable"},
		{"daftar fasilitas", "GET", "/api/v1/facilities", nil, ok, 200, ""},
		{"error database tidak bocor", "GET", "/api/v1/facilities", nil, fail, 500, "internal_error"},
		{"panic jadi error 500", "GET", "/api/v1/facilities", nil, boom, 500, "internal_error"},
		{"alamat tidak ada", "GET", "/api/v1/tidak-ada", nil, ok, 404, "not_found"},
		{"metode salah", "POST", "/api/v1/facilities", nil, ok, 405, "method_not_allowed"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			h := New(config.Config{}, slog.New(slog.DiscardHandler), fakePinger{tt.pingErr}, fakeQueries{facilities: tt.facilities}, nil).Handler()
			rec := httptest.NewRecorder()
			h.ServeHTTP(rec, httptest.NewRequest(tt.method, tt.path, http.NoBody))

			if rec.Code != tt.wantStatus {
				t.Fatalf("status = %d, seharusnya %d. Isi: %s", rec.Code, tt.wantStatus, rec.Body)
			}
			var body struct {
				Data  any      `json:"data"`
				Error apiError `json:"error"`
			}
			if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
				t.Fatalf("bukan JSON: %s", rec.Body)
			}
			if body.Error.Code != tt.wantCode {
				t.Fatalf("code = %q, seharusnya %q", body.Error.Code, tt.wantCode)
			}
			if tt.wantCode == "" && body.Data == nil {
				t.Fatal("data kosong")
			}
			if rec.Header().Get("X-Request-ID") == "" {
				t.Fatal("X-Request-ID kosong")
			}
		})
	}
}

func TestCancelledRequestIsNotAnError(t *testing.T) {
	var log strings.Builder
	q := fakeQueries{facilities: func() ([]db.Facility, error) { return nil, context.Canceled }}
	srv := New(config.Config{}, slog.New(slog.NewTextHandler(&log, nil)), fakePinger{}, q, nil).Handler()

	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	srv.ServeHTTP(httptest.NewRecorder(), httptest.NewRequestWithContext(ctx, "GET", "/api/v1/facilities", nil))
	if strings.Contains(log.String(), "level=ERROR") || !strings.Contains(log.String(), "status=499") {
		t.Errorf("permintaan yang dibatalkan browser: %s", log.String())
	}

	log.Reset()
	srv.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest("GET", "/api/v1/facilities", nil))
	if !strings.Contains(log.String(), "level=ERROR") {
		t.Errorf("error asli harus tetap tercatat: %s", log.String())
	}
}
