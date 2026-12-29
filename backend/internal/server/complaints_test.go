package server

import (
	"fmt"
	"strings"
	"testing"
)

type complaintJSON struct {
	ID        int64  `json:"id"`
	Title     string `json:"title"`
	Status    string `json:"status"`
	OwnerNote string `json:"owner_note"`
	HasPhoto  bool   `json:"has_photo"`
	UnitName  string `json:"unit_name"`
}

func (c *client) complain(leaseID int64, title string, photo []byte) (int, string) {
	c.t.Helper()
	field := "photo"
	if photo == nil {
		field = "kosong" // kolom lain, jadi server menganggapnya tanpa foto
	}
	status, code, _ := c.uploadForm("/tenant/complaints", field, photo, map[string]string{
		"lease_id": fmt.Sprint(leaseID), "title": title, "description": "Air menetes sejak pagi",
	})
	return status, code
}

func TestComplaintFlow(t *testing.T) {
	e, tenant, leaseID, _ := billing(t)
	mine := func() []complaintJSON {
		t.Helper()
		return data[[]complaintJSON](adminEnv{client: tenant}, 200, "GET", "/tenant/complaints", nil)
	}
	if status, code := tenant.complain(leaseID, "Keran bocor", png); status != 201 {
		t.Fatalf("dengan foto: %d %s", status, code)
	}
	if status, code := tenant.complain(leaseID, "Lampu mati", nil); status != 201 {
		t.Fatalf("tanpa foto: %d %s", status, code)
	}
	list := mine()
	if len(list) != 2 || list[0].HasPhoto || !list[1].HasPhoto || list[1].Status != "baru" || list[1].UnitName != "Kamar 1" {
		t.Fatalf("daftar penyewa: %+v", list)
	}

	path := fmt.Sprintf("/admin/complaints/%d", list[1].ID)
	e.want(204, "", "PATCH", path, `{"status":"dikerjakan","owner_note":"Tukang datang besok"}`)
	if got := mine()[1]; got.Status != "dikerjakan" || got.OwnerNote != "Tukang datang besok" {
		t.Errorf("balasan pemilik tidak terlihat: %+v", got)
	}
	e.want(204, "", "PATCH", path, `{"status":"dikerjakan","owner_note":"Tukang datang jam 5"}`)
	var actions string
	if err := e.pool.QueryRow(t.Context(), "SELECT string_agg(action, ',' ORDER BY id) FROM activity_logs WHERE entity_type = 'complaint'").Scan(&actions); err != nil || actions != "create,create,dikerjakan,reply" {
		t.Errorf("log aktivitas: %q %v", actions, err)
	}
	if got := data[[]complaintJSON](e, 200, "GET", "/admin/complaints?status=baru", nil); len(got) != 1 || got[0].Title != "Lampu mati" {
		t.Errorf("saringan status: %+v", got)
	}
	if rec := e.want(200, "", "GET", "/admin/summary", ""); !strings.Contains(rec.Body.String(), `"new_complaints":1`) {
		t.Errorf("ringkasan: %s", rec.Body)
	}
	e.want(422, "invalid_input", "PATCH", path, `{"status":"hilang","owner_note":""}`)
	e.want(404, "complaint_not_found", "PATCH", "/admin/complaints/999", `{"status":"baru","owner_note":""}`)

	photo := fmt.Sprintf("/complaints/%d/photo", list[1].ID)
	for _, c := range []*client{tenant, e.client} {
		if rec := c.want(200, "", "GET", photo, ""); rec.Body.String() != "isi foto-1" {
			t.Errorf("foto: %q", rec.Body)
		}
	}
	tenant.want(404, "photo_not_found", "GET", fmt.Sprintf("/complaints/%d/photo", list[0].ID), "")

	other := e.addTenant("sari@contoh.id")
	stranger := e.signIn("sari@contoh.id", other.Password)
	stranger.want(404, "complaint_not_found", "GET", photo, "")
	if got := data[[]complaintJSON](adminEnv{client: stranger}, 200, "GET", "/tenant/complaints", nil); len(got) != 0 {
		t.Errorf("melihat keluhan orang lain: %+v", got)
	}
	if status, code := stranger.complain(leaseID, "Bukan kamar saya", png); status != 404 || code != "lease_not_found" {
		t.Errorf("keluhan untuk sewa orang lain: %d %s", status, code)
	}
	if len(e.photos.files) != 1 {
		t.Errorf("foto yang ditolak tidak dihapus: %v", e.photos.files)
	}
	(&client{t: t, handler: e.handler, headers: map[string]string{}}).want(401, "not_logged_in", "GET", photo, "")
}

func TestComplaintLimits(t *testing.T) {
	e, tenant, leaseID, _ := billing(t)
	if status, _ := tenant.complain(leaseID, " ", nil); status != 422 {
		t.Errorf("judul kosong: %d", status)
	}
	if status, _ := tenant.complain(leaseID, "rusak \xff\xfe", nil); status != 422 {
		t.Errorf("teks rusak harus ditolak sebelum sampai database: %d", status)
	}
	if status, _ := tenant.complain(leaseID, "Keran", []byte("bukan gambar")); status != 422 {
		t.Errorf("bukan gambar: %d", status)
	}
	tenant.want(400, "invalid_upload", "POST", "/tenant/complaints", `{"title":"x"}`)
	for i := range maxOpenComplaints {
		if status, code := tenant.complain(leaseID, fmt.Sprintf("Keluhan %d", i), nil); status != 201 {
			t.Fatalf("keluhan %d: %d %s", i, status, code)
		}
	}
	if status, code := tenant.complain(leaseID, "Keluhan ke-11", nil); status != 409 || code != "too_many_open" {
		t.Errorf("batas keluhan: %d %s", status, code)
	}

	// Setelah sewa berakhir, riwayatnya tetap terlihat tapi tidak bisa menambah.
	e.exec("UPDATE complaints SET status = 'selesai'")
	e.want(204, "", "POST", fmt.Sprintf("/admin/leases/%d/end", leaseID), toJSON(map[string]string{"end_date": day(0)}))
	if status, code := tenant.complain(leaseID, "Sudah pindah", nil); status != 404 || code != "lease_not_found" {
		t.Errorf("setelah pindah: %d %s", status, code)
	}
	if got := data[[]complaintJSON](adminEnv{client: tenant}, 200, "GET", "/tenant/complaints", nil); len(got) != maxOpenComplaints {
		t.Errorf("riwayat keluhan hilang: %d", len(got))
	}
	if got := data[[]created](adminEnv{client: tenant}, 200, "GET", "/tenant/leases", nil); len(got) != 0 {
		t.Errorf("sewa yang berakhir masih tampil: %+v", got)
	}
}

func TestTenantSeesOwnLease(t *testing.T) {
	_, tenant, leaseID, _ := billing(t)
	type tenantLease struct {
		ID          int64    `json:"id"`
		UnitName    string   `json:"unit_name"`
		MonthlyRent int64    `json:"monthly_rent"`
		Rules       []string `json:"rules"`
	}
	got := data[[]tenantLease](adminEnv{client: tenant}, 200, "GET", "/tenant/leases", nil)
	if len(got) != 1 || got[0].ID != leaseID || got[0].UnitName != "Kamar 1" || got[0].MonthlyRent != 750000 || len(got[0].Rules) != 1 {
		t.Errorf("sewa penyewa: %+v", got)
	}
}
