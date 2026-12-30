package server

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"os"
	"slices"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgxpool"

	"kosduls/backend/internal/auth"
	"kosduls/backend/internal/config"
	"kosduls/backend/internal/database"
	"kosduls/backend/internal/db"
	"kosduls/backend/internal/media"
)

// Tes ini memeriksa semua endpoint /admin yang terdaftar, termasuk yang baru
// ditambahkan nanti. Endpoint yang lupa dikunci langsung ketahuan.
func TestEveryAdminRouteIsLocked(t *testing.T) {
	store := newStore()
	c := newClient(t, config.Config{}, store)
	tenant := store.users["penyewa@contoh.id"]
	tenant.MustChangePassword = false
	store.users["penyewa@contoh.id"] = tenant
	token, hash := auth.NewToken()
	store.sessions[string(hash)] = tenant.ID

	checked := 0
	for _, route := range c.handler.(*gin.Engine).Routes() {
		path, isAdmin := strings.CutPrefix(route.Path, "/api/v1/admin/")
		if !isAdmin {
			continue
		}
		path = "/admin/" + strings.ReplaceAll(path, ":id", "1")
		c.cookie = nil
		c.want(401, "not_logged_in", route.Method, path, "{}")
		c.cookie = &http.Cookie{Name: "kosduls_session", Value: token}
		c.want(403, "forbidden", route.Method, path, "{}")
		checked++
	}
	if checked < 12 {
		t.Fatalf("hanya %d endpoint admin yang diperiksa", checked)
	}
}

// Kebalikannya: endpoint penyewa tidak bisa dipakai akun pemilik atau pengunjung.
func TestEveryTenantRouteIsLocked(t *testing.T) {
	store := newStore()
	c := newClient(t, config.Config{}, store)
	token, hash := auth.NewToken()
	store.sessions[string(hash)] = 1

	checked := 0
	for _, route := range c.handler.(*gin.Engine).Routes() {
		path, isTenant := strings.CutPrefix(route.Path, "/api/v1/tenant/")
		if !isTenant {
			continue
		}
		path = "/tenant/" + strings.ReplaceAll(path, ":id", "1")
		c.cookie = nil
		c.want(401, "not_logged_in", route.Method, path, "{}")
		c.cookie = &http.Cookie{Name: "kosduls_session", Value: token}
		c.want(403, "forbidden", route.Method, path, "{}")
		checked++
	}
	if checked < 3 {
		t.Fatalf("hanya %d endpoint penyewa yang diperiksa", checked)
	}
	c.cookie = nil
	c.want(401, "not_logged_in", "GET", "/payments/1/proof", "")
	c.want(401, "not_logged_in", "GET", "/payments/1/receipt", "")
}

type fakePhotos struct {
	n       int
	files   map[string]bool
	failing error
}

func (f *fakePhotos) Upload(context.Context, []byte) (string, error) {
	if f.failing != nil {
		return "", f.failing
	}
	f.n++
	id := fmt.Sprintf("foto-%d", f.n)
	f.files[id] = true
	return id, nil
}
func (f *fakePhotos) Delete(_ context.Context, id string) error { delete(f.files, id); return nil }
func (f *fakePhotos) CardURL(id string) string                  { return "kartu/" + id }
func (f *fakePhotos) PhotoURL(id string) string                 { return "besar/" + id }
func (f *fakePhotos) FillURL(id, ratio string, _ int) string    { return ratio + "/" + id }
func (f *fakePhotos) UploadPrivate(ctx context.Context, b []byte) (string, error) {
	id, err := f.Upload(ctx, b)
	return id, err
}
func (f *fakePhotos) DeletePrivate(ctx context.Context, id string) error { return f.Delete(ctx, id) }
func (f *fakePhotos) FetchPrivate(_ context.Context, id string) ([]byte, error) {
	return []byte("isi " + id), nil
}

type adminEnv struct {
	*client
	pool   *pgxpool.Pool
	photos *fakePhotos
}

// newAdmin memakai PostgreSQL sungguhan di skema terpisah, supaya tidak bentrok
// dengan tes di paket database yang berjalan bersamaan.
func newAdmin(t *testing.T) adminEnv {
	t.Helper()
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL kosong")
	}
	ctx := t.Context()
	root, err := database.Connect(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer root.Close()
	if _, err := root.Exec(ctx, "DROP SCHEMA IF EXISTS server_test CASCADE; CREATE SCHEMA server_test"); err != nil {
		t.Fatal(err)
	}

	separator := "?"
	if strings.Contains(url, "?") {
		separator = "&"
	}
	pool, err := database.Connect(ctx, url+separator+"search_path=server_test")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	m, err := database.NewMigrator(pool)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := m.Up(ctx); err != nil {
		t.Fatal(err)
	}

	queries := db.New(pool)
	_, err = queries.CreateUser(ctx, db.CreateUserParams{Role: db.UserRoleOwner, Name: "Pemilik", Email: "pemilik@contoh.id", PasswordHash: auth.HashPassword(goodPassword)})
	if err != nil {
		t.Fatal(err)
	}
	photos := &fakePhotos{files: map[string]bool{}}
	gin.SetMode(gin.TestMode)
	c := &client{t: t, headers: map[string]string{}, handler: New(config.Config{}, slog.New(slog.DiscardHandler), pool, queries, photos).Handler()}
	c.want(200, "", "POST", "/auth/login", credentials("pemilik@contoh.id", goodPassword))
	return adminEnv{c, pool, photos}
}

// data mengirim permintaan yang harus berhasil dan membaca isi "data".
func data[T any](e adminEnv, status int, method, path string, body any) T {
	e.t.Helper()
	b, _ := json.Marshal(body)
	rec := e.want(status, "", method, path, string(b))
	var out struct {
		Data T `json:"data"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
		e.t.Fatal(err)
	}
	return out.Data
}

type created struct {
	ID int64 `json:"id"`
}

func property(change map[string]any) map[string]any {
	p := map[string]any{
		"type": "kos", "name": "Kos Melati", "description": "", "occupant_policy": "putri", "address": "Jl. A", "city": "Tasikmalaya",
		"latitude": -7.3, "longitude": 108.2, "rules": []string{" Tamu lapor ", ""}, "is_published": true,
	}
	for k, v := range change {
		p[k] = v
	}
	return p
}

func unit(change map[string]any) map[string]any {
	u := map[string]any{"name": "Kamar 1", "description": "", "monthly_price": 750000, "size_m2": 9, "under_maintenance": false, "facilities": []string{"ac", "wifi"}}
	for k, v := range change {
		u[k] = v
	}
	return u
}

func (c *client) upload(path string, content []byte) (int, string, *httptest.ResponseRecorder) {
	c.t.Helper()
	return c.uploadForm(path, "photo", content, nil)
}

func (c *client) uploadForm(path, field string, content []byte, values map[string]string) (int, string, *httptest.ResponseRecorder) {
	c.t.Helper()
	return c.sendForm("POST", path, field, content, values)
}

func (c *client) sendForm(method, path, field string, content []byte, values map[string]string) (int, string, *httptest.ResponseRecorder) {
	c.t.Helper()
	var body bytes.Buffer
	form := multipart.NewWriter(&body)
	for k, v := range values {
		form.WriteField(k, v)
	}
	part, _ := form.CreateFormFile(field, "../../jahat.php")
	part.Write(content)
	form.Close()
	c.headers["Content-Type"] = form.FormDataContentType()
	defer delete(c.headers, "Content-Type")
	return c.do(method, path, body.String())
}

var png = append([]byte("\x89PNG\r\n\x1a\n"), make([]byte, 100)...)

func TestPropertyAndUnitLifecycle(t *testing.T) {
	e := newAdmin(t)
	first := data[created](e, 201, "POST", "/admin/properties", property(nil))
	second := data[created](e, 201, "POST", "/admin/properties", property(nil))
	p1 := data[adminPropertyJSON](e, 200, "GET", fmt.Sprintf("/admin/properties/%d", first.ID), nil)
	p2 := data[adminPropertyJSON](e, 200, "GET", fmt.Sprintf("/admin/properties/%d", second.ID), nil)
	if p1.Slug != "kos-melati" || !strings.HasPrefix(p2.Slug, "kos-melati-") {
		t.Errorf("slug = %q dan %q", p1.Slug, p2.Slug)
	}
	if !slices.Equal(p1.Rules, []string{"Tamu lapor"}) {
		t.Errorf("peraturan tidak dirapikan: %q", p1.Rules)
	}

	units := fmt.Sprintf("/admin/properties/%d/units", first.ID)
	room := data[created](e, 201, "POST", units, unit(nil))
	e.want(422, "invalid_input", "POST", units, `{"name":"Kamar 1","monthly_price":1,"facilities":[]}`)

	// Unit langsung tampil di katalog publik, lalu hilang saat propertinya disembunyikan.
	e.want(200, "", "GET", "/units/kos-melati-kamar-1", "")
	unitPath := fmt.Sprintf("/admin/units/%d", room.ID)
	data[created](e, 200, "PUT", unitPath, unit(map[string]any{"name": "Kamar Baru", "facilities": []string{"wifi", "kasur"}, "under_maintenance": true}))
	public := data[unitDetailJSON](e, 200, "GET", "/units/kos-melati-kamar-1", nil)
	if public.Name != "Kamar Baru" || public.Status != "perbaikan" || len(public.Facilities) != 2 || public.Facilities[0].Slug != "kasur" {
		t.Errorf("perubahan tidak tersimpan: %+v", public)
	}
	propertyPath := fmt.Sprintf("/admin/properties/%d", first.ID)
	data[created](e, 200, "PUT", propertyPath, property(map[string]any{"name": "Kos Mawar", "is_published": false, "latitude": nil, "longitude": nil}))
	e.want(404, "unit_not_found", "GET", "/units/kos-melati-kamar-1", "")

	e.want(409, "property_in_use", "DELETE", propertyPath, "")
	_, err := e.pool.Exec(t.Context(), `INSERT INTO inquiries (unit_id, type, name, phone, preferred_date) VALUES ($1, 'survei', 'A', '08', '2027-01-01')`, room.ID)
	if err != nil {
		t.Fatal(err)
	}
	e.want(409, "unit_in_use", "DELETE", unitPath, "")
	if _, err := e.pool.Exec(t.Context(), "DELETE FROM inquiries"); err != nil {
		t.Fatal(err)
	}
	e.want(204, "", "DELETE", unitPath, "")
	e.want(204, "", "DELETE", propertyPath, "")
	e.want(404, "property_not_found", "GET", propertyPath, "")
	e.want(404, "unit_not_found", "PUT", unitPath, `{"name":"X","monthly_price":1}`)

	var logged int
	if err := e.pool.QueryRow(t.Context(), "SELECT count(*) FROM activity_logs WHERE actor_id IS NOT NULL").Scan(&logged); err != nil || logged != 7 {
		t.Errorf("aktivitas tercatat = %d, seharusnya 7 (%v)", logged, err)
	}
}

func TestPropertyInputIsChecked(t *testing.T) {
	e := newAdmin(t)
	for name, tt := range map[string]struct {
		change map[string]any
		field  string
	}{
		"nama kosong":           {map[string]any{"name": "  "}, "name"},
		"tipe salah":            {map[string]any{"type": "villa"}, "type"},
		"titik setengah":        {map[string]any{"longitude": nil}, "location"},
		"titik di luar bumi":    {map[string]any{"latitude": 91}, "location"},
		"karakter nol":          {map[string]any{"city": "a\x00b"}, "city"},
		"peraturan kepanjangan": {map[string]any{"rules": []string{strings.Repeat("a", 201)}}, "rules"},
	} {
		b, _ := json.Marshal(property(tt.change))
		rec := e.want(422, "invalid_input", "POST", "/admin/properties", string(b))
		if !strings.Contains(rec.Body.String(), `"`+tt.field+`":`) {
			t.Errorf("%s: kolom %s tidak disebut: %s", name, tt.field, rec.Body)
		}
	}
	p := data[created](e, 201, "POST", "/admin/properties", property(nil))
	for name, change := range map[string]map[string]any{
		"harga nol": {"monthly_price": 0}, "luas minus": {"size_m2": -1}, "fasilitas asing": {"facilities": []string{"helipad"}},
	} {
		b, _ := json.Marshal(unit(change))
		if status, code, _ := e.do("POST", fmt.Sprintf("/admin/properties/%d/units", p.ID), string(b)); status != 422 {
			t.Errorf("%s: %d %s", name, status, code)
		}
	}
	e.want(404, "not_found", "GET", "/admin/properties/abc", "")
}

func TestPhotos(t *testing.T) {
	e := newAdmin(t)
	p := data[created](e, 201, "POST", "/admin/properties", property(nil))
	u := data[created](e, 201, "POST", fmt.Sprintf("/admin/properties/%d/units", p.ID), unit(nil))
	propertyPhotos := fmt.Sprintf("/admin/properties/%d/photos", p.ID)
	unitPhotos := fmt.Sprintf("/admin/units/%d/photos", u.ID)
	cover := func() string {
		t.Helper()
		d := data[unitDetailJSON](e, 200, "GET", "/units/kos-melati-kamar-1", nil)
		if d.CoverURL == nil {
			return ""
		}
		return *d.CoverURL
	}
	add := func(path string) int64 {
		t.Helper()
		status, code, rec := e.upload(path, png)
		if status != 201 {
			t.Fatalf("unggah: %d %s", status, code)
		}
		var out struct{ Data adminPhotoJSON }
		if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
			t.Fatal(err)
		}
		return out.Data.ID
	}

	if cover() != "" {
		t.Error("belum ada foto, tapi sampul terisi")
	}
	add(propertyPhotos) // foto-1
	if cover() != "kartu/foto-1" {
		t.Errorf("foto properti harus jadi cadangan: %s", cover())
	}
	add(unitPhotos)          // foto-2
	third := add(unitPhotos) // foto-3
	if cover() != "kartu/foto-2" {
		t.Errorf("foto unit harus didahulukan: %s", cover())
	}
	e.want(204, "", "POST", fmt.Sprintf("/admin/photos/%d/cover", third), "")
	detail := data[unitDetailJSON](e, 200, "GET", "/units/kos-melati-kamar-1", nil)
	urls := []string{}
	for _, ph := range detail.Photos {
		urls = append(urls, ph.URL)
	}
	if !slices.Equal(urls, []string{"besar/foto-3", "besar/foto-2", "besar/foto-1"}) {
		t.Errorf("urutan galeri: %v", urls)
	}

	e.want(204, "", "DELETE", fmt.Sprintf("/admin/photos/%d", third), "")
	e.want(404, "photo_not_found", "DELETE", fmt.Sprintf("/admin/photos/%d", third), "")
	if e.photos.files["foto-3"] {
		t.Error("file masih ada di Cloudinary")
	}

	for name, tt := range map[string]struct {
		path    string
		content []byte
		status  int
	}{
		"bukan gambar":          {unitPhotos, []byte("<?php echo 1;"), 422},
		"SVG bisa berisi skrip": {unitPhotos, []byte(`<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>`), 422},
		"terlalu besar":         {unitPhotos, append(slices.Clone(png), make([]byte, maxPhotoBytes+200<<10)...), 413},
		"unit tidak ada":        {"/admin/units/999/photos", png, 404},
	} {
		if status, code, _ := e.upload(tt.path, tt.content); status != tt.status {
			t.Errorf("%s: %d %s, seharusnya %d", name, status, code, tt.status)
		}
	}
	e.photos.failing = media.ErrBadImage
	if status, _, _ := e.upload(unitPhotos, png); status != 422 {
		t.Errorf("gambar rusak: %d", status)
	}
	e.photos.failing = errors.New("mati")
	if status, code, _ := e.upload(unitPhotos, png); status != 502 || code != "upload_failed" {
		t.Errorf("Cloudinary mati: %d %s", status, code)
	}
	e.photos.failing = nil

	for range maxPhotosEach - 1 {
		add(unitPhotos)
	}
	if status, _, _ := e.upload(unitPhotos, png); status != 422 {
		t.Errorf("foto ke-11 harus ditolak: %d", status)
	}

	// Menghapus unit ikut menghapus semua filenya. Foto properti tetap ada.
	e.want(204, "", "DELETE", fmt.Sprintf("/admin/units/%d", u.ID), "")
	if len(e.photos.files) != 1 {
		t.Errorf("file tersisa: %v", e.photos.files)
	}
}

func TestReplacePhoto(t *testing.T) {
	e := newAdmin(t)
	p := data[created](e, 201, "POST", "/admin/properties", property(nil))
	path := fmt.Sprintf("/admin/properties/%d", p.ID)
	for range 2 {
		if status, code, _ := e.upload(path+"/photos", png); status != 201 {
			t.Fatalf("unggah: %d %s", status, code)
		}
	}
	first := data[adminPropertyJSON](e, 200, "GET", path, nil).Photos[0]
	replace := func(id int64, content []byte) (int, string) {
		status, code, _ := e.sendForm("PUT", fmt.Sprintf("/admin/photos/%d", id), "photo", content, nil)
		return status, code
	}

	if status, code := replace(first.ID, png); status != 200 {
		t.Fatalf("ganti: %d %s", status, code)
	}
	photos := data[adminPropertyJSON](e, 200, "GET", path, nil).Photos
	if len(photos) != 2 || photos[0].ID != first.ID || photos[0].URL != "besar/foto-3" || photos[1].URL != "besar/foto-2" {
		t.Errorf("foto sampul harus tetap di urutan pertama: %+v", photos)
	}
	if e.photos.files["foto-1"] || len(e.photos.files) != 2 {
		t.Errorf("file lama belum dihapus: %v", e.photos.files)
	}

	// Kalau gagal, foto lama tetap dipakai dan tidak ada file baru yang tertinggal.
	if status, _ := replace(first.ID, []byte("bukan gambar")); status != 422 {
		t.Errorf("bukan gambar: %d", status)
	}
	if status, code := replace(999, png); status != 404 || code != "photo_not_found" {
		t.Errorf("foto tidak ada: %d %s", status, code)
	}
	// Foto sampai 10 MB harus muat, sama seperti saat menambah.
	if status, code := replace(first.ID, append(slices.Clone(png), make([]byte, 5<<20)...)); status != 200 {
		t.Errorf("foto 5 MB: %d %s", status, code)
	}
	if len(e.photos.files) != 2 || !e.photos.files["foto-4"] {
		t.Errorf("file tersisa: %v", e.photos.files)
	}
}

func TestSiteImages(t *testing.T) {
	e := newAdmin(t)
	type site struct {
		Images map[string]*string `json:"images"`
	}
	images := func() map[string]*string { return data[site](e, 200, "GET", "/site", nil).Images }
	save := func(slot string, content []byte) (int, string) {
		status, code, _ := e.sendForm("PUT", "/admin/site-images/"+slot, "photo", content, nil)
		return status, code
	}

	if got := images(); len(got) != 3 || got["utama"] != nil || got["kos"] != nil || got["kontrakan"] != nil {
		t.Fatalf("awalnya semua memakai ilustrasi: %v", got)
	}
	for _, slot := range []string{"utama", "kos", "utama"} {
		if status, code := save(slot, png); status != 204 {
			t.Fatalf("%s: %d %s", slot, status, code)
		}
	}
	got := images()
	if got["utama"] == nil || *got["utama"] != "4:5/foto-3" || got["kos"] == nil || *got["kos"] != "8:5/foto-2" || got["kontrakan"] != nil {
		t.Errorf("gambar beranda: %v", got)
	}
	if e.photos.files["foto-1"] {
		t.Error("gambar lama belum dihapus")
	}

	if status, _ := save("utama", []byte("<svg/>")); status != 422 {
		t.Errorf("bukan gambar: %d", status)
	}
	if status, code := save("logo", png); status != 404 {
		t.Errorf("tempat asing: %d %s", status, code)
	}
	e.want(404, "not_found", "DELETE", "/admin/site-images/logo", "")
	e.want(204, "", "DELETE", "/admin/site-images/utama", "")
	e.want(204, "", "DELETE", "/admin/site-images/utama", "")
	if images()["utama"] != nil || len(e.photos.files) != 1 {
		t.Errorf("setelah dikembalikan: %v, file %v", images(), e.photos.files)
	}
}

func TestSlugify(t *testing.T) {
	for in, want := range map[string]string{
		"Kos Melati 2": "kos-melati-2", "  Rumah -- A/1 ": "rumah-a-1", "!!!": "hunian", strings.Repeat("ab ", 40): strings.TrimSuffix(strings.Repeat("ab-", 20), "-"),
	} {
		if got := slugify(in); got != want {
			t.Errorf("slugify(%q) = %q, seharusnya %q", in, got, want)
		}
	}
}
