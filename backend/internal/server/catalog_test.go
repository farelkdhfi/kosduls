package server

import (
	"context"
	"encoding/json"
	"log/slog"
	"maps"
	"net/http"
	"net/http/httptest"
	"net/url"
	"slices"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5"

	"kosduls/backend/internal/config"
	"kosduls/backend/internal/db"
)

func TestParseCatalogQuery(t *testing.T) {
	tests := []struct {
		name, query string
		wantInvalid []string
	}{
		{"kosong", "", nil},
		{"lengkap", "q=melati&type=kos&policy=putri&min_price=500000&max_price=900000&facilities=ac,wifi&available=true&sort=price_asc&page=2&per_page=20", nil},
		{"tipe tidak dikenal", "type=apartemen", []string{"type"}},
		{"harga bukan angka", "min_price=murah", []string{"min_price"}},
		{"harga terbalik", "min_price=900000&max_price=500000", []string{"min_price"}},
		{"halaman nol", "page=0", []string{"page"}},
		{"per_page terlalu besar", "per_page=1000", []string{"per_page"}},
		{"kata kunci terlalu panjang", "q=" + strings.Repeat("a", 101), []string{"q"}},
		{"karakter nol ditolak sebelum sampai database", "q=a%00b", []string{"q"}},
		{"fasilitas aneh", "facilities=ac,DROP%20TABLE", []string{"facilities"}},
		{"beberapa salah sekaligus", "type=x&sort=y", []string{"sort", "type"}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			v, err := url.ParseQuery(tt.query)
			if err != nil {
				t.Fatal(err)
			}
			_, fields := parseCatalogQuery(v)
			if got := slices.Sorted(maps.Keys(fields)); !slices.Equal(got, tt.wantInvalid) {
				t.Fatalf("salah = %v, seharusnya %v", got, tt.wantInvalid)
			}
		})
	}
}

func TestCatalogParams(t *testing.T) {
	v, _ := url.ParseQuery("facilities=ac,wifi,ac&page=3&per_page=10&min_price=500000")
	q, _ := parseCatalogQuery(v)
	p := q.params()
	if !slices.Equal(p.Facilities, []string{"ac", "wifi"}) {
		t.Errorf("fasilitas ganda tidak dibuang: %v", p.Facilities)
	}
	if p.PageLimit != 10 || p.PageOffset != 20 {
		t.Errorf("limit %d offset %d, seharusnya 10 dan 20", p.PageLimit, p.PageOffset)
	}
	if !p.MinPrice.Valid || p.MaxPrice.Valid || p.Search.Valid || p.PropertyType.Valid {
		t.Errorf("filter kosong harus NULL: %+v", p)
	}
}

type catalogQueries struct {
	db.Querier
	list func(db.ListCatalogParams) []db.ListCatalogRow
}

func (f catalogQueries) ListCatalog(_ context.Context, p db.ListCatalogParams) ([]db.ListCatalogRow, error) {
	return f.list(p), nil
}

func (f catalogQueries) GetCatalogUnit(_ context.Context, slug string) (db.UnitCatalog, error) {
	if slug != "kamar-1" {
		return db.UnitCatalog{}, pgx.ErrNoRows
	}
	return db.UnitCatalog{Slug: slug, Name: "Kamar 1", Status: "tersedia", Address: "Jl. A", Rules: []string{"Tamu lapor"}}, nil
}

func serve(t *testing.T, q db.Querier, path string) (int, map[string]any) {
	t.Helper()
	gin.SetMode(gin.TestMode)
	rec := httptest.NewRecorder()
	New(config.Config{}, slog.New(slog.DiscardHandler), fakePinger{}, q, nil).Handler().
		ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, http.NoBody))
	var body map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("bukan JSON: %s", rec.Body)
	}
	return rec.Code, body
}

func TestListUnitsPastLastPageKeepsTotal(t *testing.T) {
	q := catalogQueries{list: func(p db.ListCatalogParams) []db.ListCatalogRow {
		if p.PageOffset > 0 {
			return nil
		}
		return []db.ListCatalogRow{{Slug: "kamar-1", Total: 5}}
	}}
	status, body := serve(t, q, "/api/v1/units?page=9")
	if status != 200 || len(body["data"].([]any)) != 0 || body["meta"].(map[string]any)["total"] != 5.0 {
		t.Fatalf("status %d, isi %v", status, body)
	}
}

func TestListUnitsRejectsInvalidFilter(t *testing.T) {
	q := catalogQueries{list: func(db.ListCatalogParams) []db.ListCatalogRow {
		t.Error("database tidak boleh dipanggil")
		return nil
	}}
	if status, body := serve(t, q, "/api/v1/units?type=x"); status != 422 {
		t.Fatalf("status %d, isi %v", status, body)
	}
}

func TestGetUnit(t *testing.T) {
	status, body := serve(t, catalogQueries{}, "/api/v1/units/kamar-1")
	data, _ := body["data"].(map[string]any)
	property, _ := data["property"].(map[string]any)
	if status != 200 || data["name"] != "Kamar 1" || property["address"] != "Jl. A" {
		t.Fatalf("status %d, isi %v", status, body)
	}
	if status, _ := serve(t, catalogQueries{}, "/api/v1/units/tidak-ada"); status != 404 {
		t.Fatalf("status %d, seharusnya 404", status)
	}
}
