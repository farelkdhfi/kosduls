package database

import (
	"context"
	"os"
	"slices"
	"testing"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"kosduls/backend/internal/db"
)

func TestCatalogFilters(t *testing.T) {
	pool := testPool(t)
	m, err := NewMigrator(pool)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := m.Up(t.Context()); err != nil {
		t.Fatal(err)
	}
	seed, err := os.ReadFile("../../cmd/seed/seed.sql")
	if err != nil {
		t.Fatal(err)
	}
	tx, err := pool.Begin(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback(context.Background())
	if _, err := tx.Exec(t.Context(), string(seed), pgx.QueryExecModeSimpleProtocol); err != nil {
		t.Fatalf("seed: %v", err)
	}
	q := db.New(tx)

	text := func(s string) pgtype.Text { return pgtype.Text{String: s, Valid: true} }
	price := func(n int64) pgtype.Int8 { return pgtype.Int8{Int64: n, Valid: true} }

	tests := []struct {
		name      string
		params    db.ListCatalogParams
		wantTotal int64
		wantFirst string
	}{
		{"semua yang dipublikasikan", db.ListCatalogParams{}, 9, "kontrakan-contoh-anggrek-rumah-2"},
		{"cari nama properti tanpa peduli huruf besar", db.ListCatalogParams{Search: text("MELATI")}, 4, ""},
		{"tanda persen bukan wildcard", db.ListCatalogParams{Search: text("%")}, 0, ""},
		{"tipe kontrakan", db.ListCatalogParams{PropertyType: db.NullPropertyType{PropertyType: "kontrakan", Valid: true}}, 2, ""},
		{"khusus putra", db.ListCatalogParams{OccupantPolicy: db.NullOccupantPolicy{OccupantPolicy: "putra", Valid: true}}, 3, ""},
		{"batas harga ikut dihitung", db.ListCatalogParams{MinPrice: price(650000), MaxPrice: price(850000)}, 3, ""},
		{"harus punya semua fasilitas", db.ListCatalogParams{Facilities: []string{"ac", "kamar-mandi-dalam"}}, 2, ""},
		{"terisi dan perbaikan disembunyikan", db.ListCatalogParams{OnlyAvailable: true}, 7, ""},
		{"termurah dulu", db.ListCatalogParams{Sort: "price_asc"}, 9, "kos-contoh-cemara-kamar-a1"},
		{"termahal dulu", db.ListCatalogParams{Sort: "price_desc"}, 9, "kontrakan-contoh-anggrek-rumah-2"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			tt.params.PageLimit = 2
			if tt.params.Facilities == nil {
				tt.params.Facilities = []string{}
			}
			rows, err := q.ListCatalog(t.Context(), tt.params)
			if err != nil {
				t.Fatal(err)
			}
			var total int64
			if len(rows) > 0 {
				total = rows[0].Total
			}
			if total != tt.wantTotal {
				t.Fatalf("total = %d, seharusnya %d", total, tt.wantTotal)
			}
			if tt.wantFirst != "" && rows[0].Slug != tt.wantFirst {
				t.Fatalf("pertama = %s, seharusnya %s", rows[0].Slug, tt.wantFirst)
			}
		})
	}

	for slug, want := range map[string]string{
		"kos-contoh-melati-kamar-1": "tersedia",
		"kos-contoh-melati-kamar-2": "terisi",
		"kos-contoh-melati-kamar-6": "perbaikan",
	} {
		u, err := q.GetCatalogUnit(t.Context(), slug)
		if err != nil || u.Status != want {
			t.Errorf("%s: status %q, err %v, seharusnya %q", slug, u.Status, err, want)
		}
		if !slices.IsSorted(u.FacilityNames) {
			t.Errorf("%s: fasilitas tidak urut: %v", slug, u.FacilityNames)
		}
	}
	if _, err := q.GetCatalogUnit(t.Context(), "kos-contoh-belum-tampil-kamar-1"); err != pgx.ErrNoRows {
		t.Errorf("unit yang belum dipublikasikan bisa dibuka: %v", err)
	}
}
