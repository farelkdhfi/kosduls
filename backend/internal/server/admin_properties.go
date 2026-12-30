package server

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"net/http"
	"slices"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"kosduls/backend/internal/db"
)

type adminPhotoJSON struct {
	ID  int64  `json:"id"`
	URL string `json:"url"`
}

type adminUnitJSON struct {
	ID               int64            `json:"id"`
	Slug             string           `json:"slug"`
	Name             string           `json:"name"`
	Category         string           `json:"category"`
	Description      string           `json:"description"`
	MonthlyPrice     int64            `json:"monthly_price"`
	SizeM2           *int32           `json:"size_m2"`
	Status           string           `json:"status"`
	UnderMaintenance bool             `json:"under_maintenance"`
	Facilities       []facilityJSON   `json:"facilities"`
	Photos           []adminPhotoJSON `json:"photos"`
}

type adminPropertyJSON struct {
	ID             int64             `json:"id"`
	Slug           string            `json:"slug"`
	Type           db.PropertyType   `json:"type"`
	Name           string            `json:"name"`
	Description    string            `json:"description"`
	OccupantPolicy db.OccupantPolicy `json:"occupant_policy"`
	Address        string            `json:"address"`
	City           string            `json:"city"`
	Latitude       *float64          `json:"latitude"`
	Longitude      *float64          `json:"longitude"`
	Rules          []string          `json:"rules"`
	IsPublished    bool              `json:"is_published"`
	Photos         []adminPhotoJSON  `json:"photos"`
	Units          []adminUnitJSON   `json:"units"`
}

type propertyInput struct {
	Type           string   `json:"type"`
	Name           string   `json:"name"`
	Description    string   `json:"description"`
	OccupantPolicy string   `json:"occupant_policy"`
	Address        string   `json:"address"`
	City           string   `json:"city"`
	Latitude       *float64 `json:"latitude"`
	Longitude      *float64 `json:"longitude"`
	Rules          []string `json:"rules"`
	IsPublished    bool     `json:"is_published"`
}

func (in *propertyInput) check() checker {
	f := checker{}
	in.Name = f.text("name", in.Name, true, 100)
	in.Description = f.text("description", in.Description, false, 2000)
	in.Address = f.text("address", in.Address, true, 300)
	in.City = f.text("city", in.City, true, 100)
	f.require(in.Type == "kos" || in.Type == "kontrakan", "type", "Pilih kos atau kontrakan.")
	f.require(slices.Contains([]string{"putra", "putri", "campur"}, in.OccupantPolicy), "occupant_policy", "Pilih putra, putri, atau campur.")

	switch lat, lng := in.Latitude, in.Longitude; {
	case (lat == nil) != (lng == nil):
		f["location"] = "Titik lokasi belum lengkap."
	case lat != nil && (*lat < -90 || *lat > 90 || *lng < -180 || *lng > 180):
		f["location"] = "Titik lokasi tidak ada di peta."
	}

	rules := []string{}
	for _, rule := range in.Rules {
		if rule = f.text("rules", rule, false, 200); rule != "" {
			rules = append(rules, rule)
		}
	}
	f.require(len(rules) <= 20, "rules", "Paling banyak 20 peraturan.")
	in.Rules = rules
	return f
}

func (s *Server) listProperties(c *gin.Context) {
	rows, err := s.queries.ListAdminProperties(c.Request.Context())
	if err != nil {
		s.internalError(c, "ambil properti", err)
		return
	}
	out := make([]gin.H, len(rows))
	for i, r := range rows {
		out[i] = gin.H{
			"id": r.ID, "name": r.Name, "type": r.Type, "city": r.City, "is_published": r.IsPublished,
			"unit_count": r.UnitCount, "occupied_count": r.OccupiedCount, "cover_url": s.cardURL(r.CoverPublicID),
		}
	}
	respondData(c, http.StatusOK, out)
}

func (s *Server) getProperty(c *gin.Context) {
	id, ok := pathID(c)
	if !ok {
		return
	}
	ctx := c.Request.Context()
	p, err := s.queries.GetProperty(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		respondPropertyNotFound(c)
		return
	}
	if err != nil {
		s.internalError(c, "ambil properti", err)
		return
	}
	units, err := s.queries.ListPropertyUnits(ctx, id)
	if err != nil {
		s.internalError(c, "ambil unit", err)
		return
	}
	photos, err := s.queries.ListPropertyPhotos(ctx, id)
	if err != nil {
		s.internalError(c, "ambil foto", err)
		return
	}

	out := adminPropertyJSON{
		ID: p.ID, Slug: p.Slug, Type: p.Type, Name: p.Name, Description: p.Description, OccupantPolicy: p.OccupantPolicy,
		Address: p.Address, City: p.City, Latitude: float8Ptr(p.Latitude), Longitude: float8Ptr(p.Longitude),
		Rules: p.Rules, IsPublished: p.IsPublished, Photos: []adminPhotoJSON{}, Units: make([]adminUnitJSON, len(units)),
	}
	unitPhotos := map[int64][]adminPhotoJSON{}
	for _, ph := range photos {
		photo := adminPhotoJSON{ID: ph.ID, URL: s.photoURL(ph.PublicID)}
		if ph.UnitID.Valid {
			unitPhotos[ph.UnitID.Int64] = append(unitPhotos[ph.UnitID.Int64], photo)
		} else {
			out.Photos = append(out.Photos, photo)
		}
	}
	for i, u := range units {
		out.Units[i] = adminUnitJSON{
			ID: u.ID, Slug: u.Slug, Name: u.Name, Category: u.Category, Description: u.Description, MonthlyPrice: u.MonthlyPrice, SizeM2: int4Ptr(u.SizeM2),
			Status: u.Status, UnderMaintenance: u.UnderMaintenance, Facilities: facilitiesOf(u.FacilitySlugs, u.FacilityNames),
			Photos: append([]adminPhotoJSON{}, unitPhotos[u.ID]...),
		}
	}
	respondData(c, http.StatusOK, out)
}

func (s *Server) createProperty(c *gin.Context) {
	var in propertyInput
	if !decodeJSON(c, &in) || in.check().failed(c) {
		return
	}
	id, err := withUniqueSlug(slugify(in.Name), "properties_slug_key", func(slug string) (int64, error) {
		return s.queries.CreateProperty(c.Request.Context(), db.CreatePropertyParams{
			Slug: slug, Type: db.PropertyType(in.Type), Name: in.Name, Description: in.Description,
			OccupantPolicy: db.OccupantPolicy(in.OccupantPolicy), Address: in.Address, City: in.City,
			Latitude: toFloat8(in.Latitude), Longitude: toFloat8(in.Longitude), Rules: in.Rules, IsPublished: in.IsPublished,
		})
	})
	if err != nil {
		s.internalError(c, "tambah properti", err)
		return
	}
	s.logActivity(c, "create", "property", id, in.Name)
	respondData(c, http.StatusCreated, gin.H{"id": id})
}

func (s *Server) updateProperty(c *gin.Context) {
	id, ok := pathID(c)
	if !ok {
		return
	}
	var in propertyInput
	if !decodeJSON(c, &in) || in.check().failed(c) {
		return
	}
	n, err := s.queries.UpdateProperty(c.Request.Context(), db.UpdatePropertyParams{
		ID: id, Type: db.PropertyType(in.Type), Name: in.Name, Description: in.Description,
		OccupantPolicy: db.OccupantPolicy(in.OccupantPolicy), Address: in.Address, City: in.City,
		Latitude: toFloat8(in.Latitude), Longitude: toFloat8(in.Longitude), Rules: in.Rules, IsPublished: in.IsPublished,
	})
	if err != nil {
		s.internalError(c, "ubah properti", err)
		return
	}
	if n == 0 {
		respondPropertyNotFound(c)
		return
	}
	s.logActivity(c, "update", "property", id, in.Name)
	respondData(c, http.StatusOK, gin.H{"id": id})
}

func (s *Server) deleteProperty(c *gin.Context) {
	id, ok := pathID(c)
	if !ok {
		return
	}
	ctx := c.Request.Context()
	photos, err := s.queries.ListPropertyPhotos(ctx, id)
	if err != nil {
		s.internalError(c, "ambil foto", err)
		return
	}
	n, err := s.queries.DeleteProperty(ctx, id)
	if isForeignKeyError(err) {
		respondError(c, http.StatusConflict, "property_in_use", "Properti ini masih punya kamar, rumah, atau catatan pengeluaran, jadi belum bisa dihapus.")
		return
	}
	if err != nil {
		s.internalError(c, "hapus properti", err)
		return
	}
	if n == 0 {
		respondPropertyNotFound(c)
		return
	}
	for _, ph := range photos {
		s.removeFile(c, ph.PublicID)
	}
	s.logActivity(c, "delete", "property", id, "")
	c.Status(http.StatusNoContent)
}

type unitInput struct {
	Name             string   `json:"name"`
	Category         string   `json:"category"`
	Description      string   `json:"description"`
	MonthlyPrice     int64    `json:"monthly_price"`
	SizeM2           *int32   `json:"size_m2"`
	UnderMaintenance bool     `json:"under_maintenance"`
	Facilities       []string `json:"facilities"`
}

// readUnit membaca dan memeriksa isian unit. Kalau gagal, jawabannya sudah dikirim.
func (s *Server) readUnit(c *gin.Context) (in unitInput, ok bool) {
	if !decodeJSON(c, &in) {
		return in, false
	}
	f := checker{}
	in.Name = f.text("name", in.Name, true, 60)
	in.Category = f.text("category", in.Category, false, 40)
	in.Description = f.text("description", in.Description, false, 2000)
	f.require(in.MonthlyPrice >= 1 && in.MonthlyPrice <= maxPrice, "monthly_price", "Isi harga antara Rp1 dan Rp1 miliar.")
	f.require(in.SizeM2 == nil || *in.SizeM2 >= 1 && *in.SizeM2 <= 10_000, "size_m2", "Isi luas antara 1 dan 10.000 m².")

	known, err := s.queries.ListFacilities(c.Request.Context())
	if err != nil {
		s.internalError(c, "ambil fasilitas", err)
		return in, false
	}
	for _, slug := range in.Facilities {
		f.require(slices.ContainsFunc(known, func(k db.Facility) bool { return k.Slug == slug }), "facilities", "Ada fasilitas yang tidak dikenal.")
	}
	if in.Facilities == nil {
		in.Facilities = []string{}
	}
	return in, !f.failed(c)
}

func (s *Server) createUnit(c *gin.Context) {
	propertyID, ok := pathID(c)
	if !ok {
		return
	}
	in, ok := s.readUnit(c)
	if !ok {
		return
	}
	ctx := c.Request.Context()
	property, err := s.queries.GetProperty(ctx, propertyID)
	if errors.Is(err, pgx.ErrNoRows) {
		respondPropertyNotFound(c)
		return
	}
	if err != nil {
		s.internalError(c, "ambil properti", err)
		return
	}
	id, err := withUniqueSlug(property.Slug+"-"+slugify(in.Name), "units_slug_key", func(slug string) (int64, error) {
		return s.queries.CreateUnit(ctx, db.CreateUnitParams{
			PropertyID: propertyID, Slug: slug, Name: in.Name, Category: in.Category, Description: in.Description, MonthlyPrice: in.MonthlyPrice,
			SizeM2: toInt4(in.SizeM2), UnderMaintenance: in.UnderMaintenance, Facilities: in.Facilities,
		})
	})
	if s.unitSaveFailed(c, err) {
		return
	}
	s.logActivity(c, "create", "unit", id, in.Name)
	respondData(c, http.StatusCreated, gin.H{"id": id})
}

func (s *Server) updateUnit(c *gin.Context) {
	id, ok := pathID(c)
	if !ok {
		return
	}
	in, ok := s.readUnit(c)
	if !ok {
		return
	}
	_, err := s.queries.UpdateUnit(c.Request.Context(), db.UpdateUnitParams{
		ID: id, Name: in.Name, Category: in.Category, Description: in.Description, MonthlyPrice: in.MonthlyPrice,
		SizeM2: toInt4(in.SizeM2), UnderMaintenance: in.UnderMaintenance, Facilities: in.Facilities,
	})
	if s.unitSaveFailed(c, err) {
		return
	}
	s.logActivity(c, "update", "unit", id, in.Name)
	respondData(c, http.StatusOK, gin.H{"id": id})
}

func (s *Server) unitSaveFailed(c *gin.Context, err error) bool {
	switch {
	case err == nil:
		return false
	case errors.Is(err, pgx.ErrNoRows):
		respondUnitNotFound(c)
	case violates(err, "units_property_id_name_key"):
		respondInvalid(c, map[string]string{"name": "Nama ini sudah dipakai di properti yang sama."})
	default:
		s.internalError(c, "simpan unit", err)
	}
	return true
}

func (s *Server) deleteUnit(c *gin.Context) {
	id, ok := pathID(c)
	if !ok {
		return
	}
	ctx := c.Request.Context()
	photos, err := s.queries.ListUnitPhotoIDs(ctx, id)
	if err != nil {
		s.internalError(c, "ambil foto", err)
		return
	}
	n, err := s.queries.DeleteUnit(ctx, id)
	if isForeignKeyError(err) {
		respondError(c, http.StatusConflict, "unit_in_use", "Sudah ada riwayat sewa atau permintaan untuk hunian ini, jadi tidak bisa dihapus.")
		return
	}
	if err != nil {
		s.internalError(c, "hapus unit", err)
		return
	}
	if n == 0 {
		respondUnitNotFound(c)
		return
	}
	for _, publicID := range photos {
		s.removeFile(c, publicID)
	}
	s.logActivity(c, "delete", "unit", id, "")
	c.Status(http.StatusNoContent)
}

func respondPropertyNotFound(c *gin.Context) {
	respondError(c, http.StatusNotFound, "property_not_found", "Properti ini tidak ditemukan.")
}

func respondUnitNotFound(c *gin.Context) {
	respondError(c, http.StatusNotFound, "unit_not_found", "Hunian ini tidak ditemukan.")
}

// withUniqueSlug mencoba slug yang rapi dulu. Kalau sudah dipakai, ditambah
// akhiran acak. Database yang menentukan bentrok atau tidak, jadi tetap aman
// walau dua permintaan datang bersamaan.
func withUniqueSlug(base, constraint string, create func(slug string) (int64, error)) (int64, error) {
	id, err := create(base)
	for range 3 {
		if !violates(err, constraint) {
			break
		}
		id, err = create(base + "-" + strings.ToLower(rand.Text()[:5]))
	}
	return id, err
}

// logActivity mencatat siapa mengubah apa. Perubahannya sudah tersimpan, jadi
// kegagalan mencatat cukup masuk log.
func (s *Server) logActivity(c *gin.Context, action, entity string, id int64, name string) {
	details, _ := json.Marshal(map[string]string{"name": name})
	err := s.queries.LogActivity(context.WithoutCancel(c.Request.Context()), db.LogActivityParams{
		ActorID: pgtype.Int8{Int64: currentUser(c).ID, Valid: true}, Action: action, EntityType: entity,
		EntityID: pgtype.Int8{Int64: id, Valid: true}, Details: details,
	})
	if err != nil {
		s.log.Warn("catat aktivitas", "request_id", c.GetString("request_id"), "error", err)
	}
}

func toFloat8(v *float64) pgtype.Float8 {
	if v == nil {
		return pgtype.Float8{}
	}
	return pgtype.Float8{Float64: *v, Valid: true}
}

func toInt4(v *int32) pgtype.Int4 {
	if v == nil {
		return pgtype.Int4{}
	}
	return pgtype.Int4{Int32: *v, Valid: true}
}
