package server

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"sync"
	"testing"
	"time"

	"kosduls/backend/internal/db"
)

func day(offset int) string { return today().AddDate(0, 0, offset).Format(time.DateOnly) }

func (e adminEnv) addUnit(name string, change map[string]any) (propertyID, unitID int64) {
	e.t.Helper()
	p := data[created](e, 201, "POST", "/admin/properties", property(map[string]any{"name": name}))
	u := data[created](e, 201, "POST", fmt.Sprintf("/admin/properties/%d/units", p.ID), unit(change))
	return p.ID, u.ID
}

type newTenant struct {
	ID       int64  `json:"id"`
	Password string `json:"temporary_password"`
}

func (e adminEnv) addTenant(email string) newTenant {
	e.t.Helper()
	return data[newTenant](e, 201, "POST", "/admin/tenants", map[string]any{"name": "Dimas", "email": email, "phone": "0812-3456-7890"})
}

func lease(tenant, unit int64, change map[string]any) map[string]any {
	l := map[string]any{"tenant_id": tenant, "unit_id": unit, "start_date": day(-10), "monthly_rent": 750000, "deposit": 0, "due_day": 5}
	for k, v := range change {
		l[k] = v
	}
	return l
}

func toJSON(v any) string {
	b, _ := json.Marshal(v)
	return string(b)
}

func TestSettings(t *testing.T) {
	e := newAdmin(t)
	type settings struct {
		WhatsApp string `json:"whatsapp"`
		DueDay   *int16 `json:"default_due_day"`
		Deposit  int64  `json:"default_deposit"`
	}
	if got := data[settings](e, 200, "GET", "/admin/settings", nil); got.WhatsApp != "" || got.DueDay != nil || got.Deposit != 0 {
		t.Errorf("nilai awal: %+v", got)
	}
	e.want(204, "", "PUT", "/admin/settings", `{"whatsapp":"0812 3456-7890","default_due_day":5,"default_deposit":500000}`)
	if got := data[settings](e, 200, "GET", "/admin/settings", nil); got.WhatsApp != "6281234567890" || *got.DueDay != 5 || got.Deposit != 500000 {
		t.Errorf("tidak tersimpan: %+v", got)
	}
	e.want(422, "invalid_input", "PUT", "/admin/settings", `{"whatsapp":"123","default_due_day":32,"default_deposit":-1}`)
	e.want(204, "", "PUT", "/admin/settings", `{"whatsapp":"","default_due_day":null,"default_deposit":0}`)

	e.cookie = nil
	rec := e.want(200, "", "GET", "/site", "")
	if strings.Contains(rec.Body.String(), "deposit") {
		t.Errorf("pengaturan dalam ikut terlihat pengunjung: %s", rec.Body)
	}
}

func TestInquiries(t *testing.T) {
	e := newAdmin(t)
	e.addUnit("Kos Melati", nil)
	owner := e.cookie
	send := func(change map[string]any) string {
		in := map[string]any{"unit_slug": "kos-melati-kamar-1", "type": "survei", "name": "Sari", "phone": "081234567890", "preferred_date": day(1), "message": ""}
		for k, v := range change {
			in[k] = v
		}
		return toJSON(in)
	}

	e.cookie = nil
	e.want(201, "", "POST", "/inquiries", send(nil))
	e.want(409, "already_requested", "POST", "/inquiries", send(map[string]any{"phone": "+62 812-3456-7890"}))
	for name, change := range map[string]map[string]any{
		"kemarin": {"preferred_date": day(-1)}, "terlalu jauh": {"preferred_date": day(200)}, "tanggal rusak": {"preferred_date": "besok"},
		"nomor pendek": {"phone": "0812"}, "tipe salah": {"type": "beli"}, "tanpa nama": {"name": " "},
	} {
		if status, code, _ := e.do("POST", "/inquiries", send(change)); status != 422 {
			t.Errorf("%s: %d %s", name, status, code)
		}
	}
	e.want(404, "unit_not_found", "POST", "/inquiries", send(map[string]any{"unit_slug": "tidak-ada"}))
	for i := range maxInquiriesPerHour - 1 {
		e.want(201, "", "POST", "/inquiries", send(map[string]any{"phone": fmt.Sprintf("08123456780%d", i)}))
	}
	e.want(429, "too_many_attempts", "POST", "/inquiries", send(map[string]any{"phone": "081299999999"}))

	e.cookie = owner
	list := data[[]inquiryJSON](e, 200, "GET", "/admin/inquiries?status=baru", nil)
	if len(list) != maxInquiriesPerHour || list[len(list)-1].Phone != "6281234567890" || list[0].UnitName != "Kamar 1" {
		t.Fatalf("daftar permintaan: %+v", list)
	}
	path := fmt.Sprintf("/admin/inquiries/%d", list[0].ID)
	e.want(204, "", "PATCH", path, `{"status":"diterima","owner_note":"Datang sore"}`)
	if got := data[[]inquiryJSON](e, 200, "GET", "/admin/inquiries?status=diterima", nil); len(got) != 1 || got[0].OwnerNote != "Datang sore" {
		t.Errorf("perubahan tidak tersimpan: %+v", got)
	}
	e.want(422, "invalid_input", "PATCH", path, `{"status":"hilang","owner_note":""}`)
	e.want(404, "inquiry_not_found", "PATCH", "/admin/inquiries/999", `{"status":"baru","owner_note":""}`)
	e.want(422, "invalid_input", "GET", "/admin/inquiries?status=x", "")
}

func TestTenantAccount(t *testing.T) {
	e := newAdmin(t)
	tenant := e.addTenant("Dimas@Contoh.id")
	e.want(422, "invalid_input", "POST", "/admin/tenants", `{"name":"Lain","email":"dimas@contoh.id","phone":"081234567890"}`)

	login := func(password string) (int, string) {
		status, code, _ := (&client{t: t, handler: e.handler, headers: map[string]string{}}).do("POST", "/auth/login", credentials("dimas@contoh.id", password))
		return status, code
	}
	if status, _ := login(tenant.Password); status != 200 {
		t.Fatal("password awal tidak bisa dipakai masuk")
	}
	path := fmt.Sprintf("/admin/tenants/%d", tenant.ID)
	reset := data[newTenant](e, 200, "POST", path+"/reset-password", nil)
	if status, _ := login(tenant.Password); status != 401 {
		t.Error("password lama masih berlaku setelah reset")
	}
	if status, _ := login(reset.Password); status != 200 {
		t.Error("password baru tidak bisa dipakai")
	}
	e.want(204, "", "PUT", path, `{"name":"Dimas B","email":"dimas@contoh.id","phone":"081234567890","is_active":false}`)
	if status, _ := login(reset.Password); status != 401 {
		t.Error("akun nonaktif masih bisa masuk")
	}
	// Akun pemilik (ID 1) tidak boleh tersentuh lewat endpoint penyewa.
	e.want(404, "tenant_not_found", "GET", "/admin/tenants/1", "")
	e.want(404, "tenant_not_found", "POST", "/admin/tenants/1/reset-password", "{}")
}

func TestLeaseLifecycle(t *testing.T) {
	e := newAdmin(t)
	_, room := e.addUnit("Kos Melati", nil)
	tenant := e.addTenant("dimas@contoh.id")
	status := func() string {
		t.Helper()
		return data[unitDetailJSON](e, 200, "GET", "/units/kos-melati-kamar-1", nil).Status
	}

	e.want(422, "invalid_input", "POST", "/admin/leases", toJSON(lease(tenant.ID, room, map[string]any{"due_day": 32, "monthly_rent": -1})))
	e.want(409, "lease_not_possible", "POST", "/admin/leases", toJSON(lease(1, room, nil)))
	l := data[created](e, 201, "POST", "/admin/leases", lease(tenant.ID, room, nil))
	if status() != "terisi" {
		t.Error("status unit tidak berubah menjadi terisi")
	}
	e.want(409, "unit_occupied", "POST", "/admin/leases", toJSON(lease(tenant.ID, room, nil)))
	e.want(409, "unit_unavailable", "POST", "/inquiries", toJSON(map[string]any{
		"unit_slug": "kos-melati-kamar-1", "type": "survei", "name": "A", "phone": "081234567890", "preferred_date": day(1), "message": "",
	}))
	if free := data[[]db.ListAvailableUnitsRow](e, 200, "GET", "/admin/available-units", nil); len(free) != 0 {
		t.Errorf("unit terisi masih ditawarkan: %+v", free)
	}

	path := fmt.Sprintf("/admin/leases/%d", l.ID)
	e.want(204, "", "PUT", path, `{"monthly_rent":800000,"deposit":100000,"due_day":10}`)
	e.want(422, "invalid_input", "POST", path+"/end", toJSON(map[string]string{"end_date": day(1)}))
	e.want(422, "invalid_input", "POST", path+"/end", toJSON(map[string]string{"end_date": day(-11)}))
	e.want(204, "", "POST", path+"/end", toJSON(map[string]string{"end_date": day(0)}))
	e.want(404, "lease_not_found", "POST", path+"/end", toJSON(map[string]string{"end_date": day(0)}))
	e.want(404, "lease_not_found", "PUT", path, `{"monthly_rent":1,"deposit":0,"due_day":1}`)
	if status() != "tersedia" {
		t.Error("status unit tidak kembali kosong")
	}

	// Sewa yang batal sebelum penyewa masuk.
	future := data[created](e, 201, "POST", "/admin/leases", lease(tenant.ID, room, map[string]any{"start_date": day(7)}))
	e.want(204, "", "POST", fmt.Sprintf("/admin/leases/%d/end", future.ID), toJSON(map[string]string{"end_date": day(0)}))

	type detail struct {
		Leases []leaseJSON `json:"leases"`
	}
	history := data[detail](e, 200, "GET", fmt.Sprintf("/admin/tenants/%d", tenant.ID), nil).Leases
	if len(history) != 2 || history[1].MonthlyRent != 800000 || *history[1].EndDate != day(0) || *history[0].EndDate != day(7) {
		t.Errorf("riwayat sewa: %+v", history)
	}
}

func TestOnlyOneLeaseWinsAtTheSameTime(t *testing.T) {
	e := newAdmin(t)
	_, room := e.addUnit("Kos Melati", nil)
	tenant := e.addTenant("dimas@contoh.id")
	body, cookie := toJSON(lease(tenant.ID, room, nil)), e.cookie

	var wg sync.WaitGroup
	results := make(chan int, 8)
	for range cap(results) {
		wg.Go(func() {
			c := &client{t: t, handler: e.handler, cookie: cookie, headers: map[string]string{}}
			status, _, _ := c.do("POST", "/admin/leases", body)
			results <- status
		})
	}
	wg.Wait()
	close(results)
	counts := map[int]int{}
	for status := range results {
		counts[status]++
	}
	if counts[http.StatusCreated] != 1 || counts[http.StatusConflict] != cap(results)-1 {
		t.Fatalf("hasil = %v, seharusnya satu 201 dan sisanya 409", counts)
	}
}

func TestParsePhone(t *testing.T) {
	for in, want := range map[string]string{
		"0812 3456 7890": "6281234567890", "+62 812-3456-7890": "6281234567890", "6281234567890": "6281234567890", "81234567890": "6281234567890",
		"(0265) 331122": "62265331122", "+65 9123 4567": "6591234567",
		"": "", "0812": "", "bukan nomor": "", "0812345678901234567": "", "9123456789": "",
	} {
		got, ok := parsePhone(in)
		if ok != (want != "") || ok && got != want {
			t.Errorf("parsePhone(%q) = %q, %v, seharusnya %q", in, got, ok, want)
		}
	}
}
