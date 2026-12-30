package server

import (
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"kosduls/backend/internal/db"
)

const (
	defaultPerPage = 12
	maxPerPage     = 50
	maxPage        = 10_000
	maxSearchLen   = 100
	maxPrice       = 1_000_000_000
)

type facilityJSON struct {
	Slug string `json:"slug"`
	Name string `json:"name"`
}

type photoJSON struct {
	URL     string `json:"url"`
	AltText string `json:"alt_text"`
}

type propertyJSON struct {
	Slug           string            `json:"slug"`
	Name           string            `json:"name"`
	Type           db.PropertyType   `json:"type"`
	OccupantPolicy db.OccupantPolicy `json:"occupant_policy"`
	City           string            `json:"city"`
	Latitude       *float64          `json:"latitude"`
	Longitude      *float64          `json:"longitude"`
}

type unitJSON struct {
	Slug         string         `json:"slug"`
	Name         string         `json:"name"`
	Category     string         `json:"category"`
	MonthlyPrice int64          `json:"monthly_price"`
	SizeM2       *int32         `json:"size_m2"`
	Status       string         `json:"status"`
	CoverURL     *string        `json:"cover_url"`
	Facilities   []facilityJSON `json:"facilities"`
	Property     propertyJSON   `json:"property"`
}

type propertyDetailJSON struct {
	propertyJSON
	Description string   `json:"description"`
	Address     string   `json:"address"`
	Rules       []string `json:"rules"`
}

type unitDetailJSON struct {
	unitJSON
	Description string             `json:"description"`
	Photos      []photoJSON        `json:"photos"`
	Property    propertyDetailJSON `json:"property"`
}

func (s *Server) listUnits(c *gin.Context) {
	q, fields := parseCatalogQuery(c.Request.URL.Query())
	if len(fields) > 0 {
		respondInvalid(c, fields)
		return
	}

	rows, err := s.queries.ListCatalog(c.Request.Context(), q.params())
	if err != nil {
		s.internalError(c, "ambil katalog", err)
		return
	}

	var total int64
	switch {
	case len(rows) > 0:
		total = rows[0].Total
	case q.page > 1:
		// Halaman yang diminta melewati akhir. Totalnya tetap dikirim supaya
		// frontend bisa menawarkan kembali ke halaman pertama.
		first := q.params()
		first.PageLimit, first.PageOffset = 1, 0
		head, err := s.queries.ListCatalog(c.Request.Context(), first)
		if err != nil {
			s.internalError(c, "hitung katalog", err)
			return
		}
		if len(head) > 0 {
			total = head[0].Total
		}
	}

	units := make([]unitJSON, len(rows))
	for i, r := range rows {
		units[i] = unitJSON{
			Slug: r.Slug, Name: r.Name, Category: r.Category, MonthlyPrice: r.MonthlyPrice, SizeM2: int4Ptr(r.SizeM2), Status: r.Status,
			CoverURL: s.cardURL(r.CoverPublicID), Facilities: facilitiesOf(r.FacilitySlugs, r.FacilityNames),
			Property: propertyJSON{
				Slug: r.PropertySlug, Name: r.PropertyName, Type: r.PropertyType, OccupantPolicy: r.OccupantPolicy,
				City: r.City, Latitude: float8Ptr(r.Latitude), Longitude: float8Ptr(r.Longitude),
			},
		}
	}
	respondPage(c, units, q.page, q.perPage, total)
}

func (s *Server) getUnit(c *gin.Context) {
	u, err := s.queries.GetCatalogUnit(c.Request.Context(), c.Param("slug"))
	if errors.Is(err, pgx.ErrNoRows) {
		respondError(c, http.StatusNotFound, "unit_not_found", "Hunian ini tidak ditemukan atau sudah tidak ditampilkan.")
		return
	}
	if err != nil {
		s.internalError(c, "ambil detail unit", err)
		return
	}

	photos := []photoJSON{}
	if s.photos != nil && u.CoverPublicID != "" {
		gallery, err := s.queries.ListGallery(c.Request.Context(), db.ListGalleryParams{UnitID: u.ID, PropertyID: u.PropertyID})
		if err != nil {
			s.internalError(c, "ambil galeri", err)
			return
		}
		for i, publicID := range gallery {
			photos = append(photos, photoJSON{URL: s.photos.PhotoURL(publicID), AltText: fmt.Sprintf("%s, %s, foto %d", u.Name, u.PropertyName, i+1)})
		}
	}

	property := propertyJSON{
		Slug: u.PropertySlug, Name: u.PropertyName, Type: u.PropertyType, OccupantPolicy: u.OccupantPolicy,
		City: u.City, Latitude: float8Ptr(u.Latitude), Longitude: float8Ptr(u.Longitude),
	}
	respondData(c, http.StatusOK, unitDetailJSON{
		unitJSON: unitJSON{
			Slug: u.Slug, Name: u.Name, Category: u.Category, MonthlyPrice: u.MonthlyPrice, SizeM2: int4Ptr(u.SizeM2), Status: u.Status,
			CoverURL: s.cardURL(u.CoverPublicID), Facilities: facilitiesOf(u.FacilitySlugs, u.FacilityNames),
		},
		Description: u.Description,
		Photos:      photos,
		Property: propertyDetailJSON{
			propertyJSON: property, Description: u.PropertyDescription, Address: u.Address, Rules: u.Rules,
		},
	})
}

type catalogQuery struct {
	search        string
	propertyType  string
	policy        string
	minPrice      int64
	maxPrice      int64
	facilities    []string
	onlyAvailable bool
	sort          string
	page, perPage int64
}

// parseCatalogQuery mengubah query string menjadi filter. Semua kesalahan
// dikumpulkan sekaligus, supaya pengguna tidak memperbaikinya satu per satu.
func parseCatalogQuery(v url.Values) (catalogQuery, map[string]string) {
	fields := map[string]string{}

	oneOf := func(key, fallback string, allowed ...string) string {
		got := v.Get(key)
		if got == "" {
			return fallback
		}
		if !slices.Contains(allowed, got) {
			fields[key] = "Pilih salah satu: " + strings.Join(allowed, ", ") + "."
		}
		return got
	}
	number := func(key string, fallback, lowest, highest int64) int64 {
		got := v.Get(key)
		if got == "" {
			return fallback
		}
		n, err := strconv.ParseInt(got, 10, 64)
		if err != nil || n < lowest || n > highest {
			fields[key] = fmt.Sprintf("Isi dengan angka %d sampai %d.", lowest, highest)
		}
		return n
	}

	q := catalogQuery{
		search:        strings.TrimSpace(v.Get("q")),
		propertyType:  oneOf("type", "", "kos", "kontrakan"),
		policy:        oneOf("policy", "", "putra", "putri", "campur"),
		sort:          oneOf("sort", "newest", "newest", "price_asc", "price_desc"),
		onlyAvailable: oneOf("available", "false", "true", "false") == "true",
		minPrice:      number("min_price", 0, 0, maxPrice),
		maxPrice:      number("max_price", 0, 1, maxPrice),
		page:          number("page", 1, 1, maxPage),
		perPage:       number("per_page", defaultPerPage, 1, maxPerPage),
		facilities:    []string{},
	}
	if utf8.RuneCountInString(q.search) > maxSearchLen || !utf8.ValidString(q.search) || strings.ContainsRune(q.search, 0) {
		fields["q"] = fmt.Sprintf("Isi dengan teks paling panjang %d huruf.", maxSearchLen)
	}
	if q.minPrice > 0 && q.maxPrice > 0 && q.minPrice > q.maxPrice && fields["min_price"] == "" && fields["max_price"] == "" {
		fields["min_price"] = "Harga terendah melebihi harga tertinggi."
	}
	for slug := range strings.SplitSeq(v.Get("facilities"), ",") {
		slug = strings.TrimSpace(slug)
		switch {
		case slug == "" || slices.Contains(q.facilities, slug):
		case !isSlug(slug) || len(q.facilities) == 20:
			fields["facilities"] = "Isi dengan kode fasilitas yang dipisah koma."
		default:
			q.facilities = append(q.facilities, slug)
		}
	}
	return q, fields
}

func (q catalogQuery) params() db.ListCatalogParams {
	return db.ListCatalogParams{
		Search:         pgtype.Text{String: q.search, Valid: q.search != ""},
		PropertyType:   db.NullPropertyType{PropertyType: db.PropertyType(q.propertyType), Valid: q.propertyType != ""},
		OccupantPolicy: db.NullOccupantPolicy{OccupantPolicy: db.OccupantPolicy(q.policy), Valid: q.policy != ""},
		MinPrice:       pgtype.Int8{Int64: q.minPrice, Valid: q.minPrice > 0},
		MaxPrice:       pgtype.Int8{Int64: q.maxPrice, Valid: q.maxPrice > 0},
		Facilities:     q.facilities,
		OnlyAvailable:  q.onlyAvailable,
		Sort:           q.sort,
		PageLimit:      int32(q.perPage),
		PageOffset:     int32((q.page - 1) * q.perPage),
	}
}

func isSlug(s string) bool {
	return len(s) <= 100 && strings.Trim(s, "abcdefghijklmnopqrstuvwxyz0123456789-") == ""
}

func facilitiesOf(slugs, names []string) []facilityJSON {
	out := make([]facilityJSON, len(slugs))
	for i := range slugs {
		out[i] = facilityJSON{Slug: slugs[i], Name: names[i]}
	}
	return out
}

func int4Ptr(v pgtype.Int4) *int32 {
	if !v.Valid {
		return nil
	}
	return &v.Int32
}

func float8Ptr(v pgtype.Float8) *float64 {
	if !v.Valid {
		return nil
	}
	return &v.Float64
}
