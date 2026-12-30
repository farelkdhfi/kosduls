package server

import (
	"fmt"
	"testing"
	"time"
)

func TestTenantWithoutAccount(t *testing.T) {
	e := newAdmin(t)
	type result struct {
		ID       int64   `json:"id"`
		Password *string `json:"temporary_password"`
	}
	add := func(name string) result {
		t.Helper()
		return data[result](e, 201, "POST", "/admin/tenants", map[string]string{"name": name, "email": "", "phone": ""})
	}
	first := add("Pak Heri")
	add("Bu Titin") // Email kosong tidak dianggap bentrok.
	if first.Password != nil {
		t.Error("penyewa tanpa email tidak perlu password")
	}
	path := fmt.Sprintf("/admin/tenants/%d", first.ID)
	e.want(409, "no_account", "POST", path+"/reset-password", "{}")
	e.want(422, "invalid_input", "POST", "/admin/tenants", `{"name":"A","email":"salah","phone":"12"}`)

	// Akunnya bisa dibuatkan belakangan, lalu dicabut lagi dengan mengosongkan email.
	e.want(204, "", "PUT", path, `{"name":"Pak Heri","email":"heri@contoh.id","phone":"","is_active":true}`)
	password := *data[result](e, 200, "POST", path+"/reset-password", nil).Password
	tenant := e.signIn("heri@contoh.id", password)
	e.want(204, "", "PUT", path, `{"name":"Pak Heri","email":"","phone":"","is_active":true}`)
	tenant.want(401, "not_logged_in", "GET", "/tenant/invoices", "")
	tenant.cookie = nil
	tenant.want(422, "invalid_input", "POST", "/auth/login", `{"email":"","password":"x"}`)
}

func TestFreeOccupantAndUnitsOverview(t *testing.T) {
	e := newAdmin(t)
	propertyID, room := e.addUnit("Kos Melati", map[string]any{"category": "Bangunan luar"})
	data[created](e, 201, "POST", fmt.Sprintf("/admin/properties/%d/units", propertyID), unit(map[string]any{"name": "Kamar 2"}))
	tenant := e.addTenant("dimas@contoh.id")
	terms := lease(tenant.ID, room, map[string]any{"monthly_rent": 0, "due_day": 31, "start_date": day(-400)})
	leaseID := data[created](e, 201, "POST", "/admin/leases", terms).ID

	units := func() []unitOverviewJSON {
		t.Helper()
		return data[[]unitOverviewJSON](e, 200, "GET", "/admin/units", nil)
	}
	got := units()
	if len(got) != 2 || got[0].Status != "gratis" || got[0].Category != "Bangunan luar" || got[0].Occupant.NextDue != nil || got[1].Status != "tersedia" || got[1].Occupant != nil {
		t.Fatalf("data unit: %+v", got)
	}
	if status := data[unitDetailJSON](e, 200, "GET", "/units/kos-melati-kamar-1", nil); status.Status != "terisi" || status.Category != "Bangunan luar" {
		t.Errorf("pengunjung melihat: %+v", status)
	}
	if list := data[[]invoiceJSON](e, 200, "GET", "/admin/invoices", nil); len(list) != 0 {
		t.Errorf("penghuni gratis tetap ditagih: %+v", list)
	}

	// Mulai membayar: ditagih sejak bulan ini, bukan sejak masuk setahun lalu.
	e.want(204, "", "PUT", fmt.Sprintf("/admin/leases/%d", leaseID), toJSON(map[string]any{"monthly_rent": 500000, "deposit": 0, "due_day": 1}))
	list := data[[]invoiceJSON](e, 200, "GET", "/admin/invoices", nil)
	if len(list) == 0 || list[len(list)-1].Period != day(0)[:7] || list[len(list)-1].Amount != 500000 {
		t.Errorf("tagihan setelah mulai membayar: %+v", list)
	}
	if got := units()[0]; got.Status != "terisi" || got.Occupant.MonthlyRent != 500000 || *got.Occupant.NextDue < day(0) || today().Day() > 1 && got.Occupant.Arrears != 500000 {
		t.Errorf("data unit setelah membayar: %+v", got.Occupant)
	}
}

func TestBillingStart(t *testing.T) {
	e := newAdmin(t)
	_, room := e.addUnit("Kos Melati", nil)
	tenant := e.addTenant("dimas@contoh.id")
	month := func(n int) string { return thisMonth().AddDate(0, n, 0).Format("2006-01") }
	start := thisMonth().AddDate(0, -6, 0).Format(time.DateOnly)
	body := func(billing string) string {
		return toJSON(lease(tenant.ID, room, map[string]any{"start_date": start, "billing_start": billing, "due_day": 1}))
	}
	for _, bad := range []string{month(-7), month(13), "Januari"} {
		e.want(422, "invalid_input", "POST", "/admin/leases", body(bad))
	}
	e.want(201, "", "POST", "/admin/leases", body(month(-2)))
	overdue := data[[]invoiceJSON](e, 200, "GET", "/admin/invoices?status=telat", nil)
	if len(overdue) < 2 || overdue[len(overdue)-1].Period != month(-2) {
		t.Errorf("tagihan sejak bulan yang dipilih: %+v", overdue)
	}
}

func TestNextDueDate(t *testing.T) {
	for _, tt := range []struct {
		from   string
		dueDay int
		want   string
	}{
		{"2027-01-10", 10, "2027-01-10"}, {"2027-01-11", 10, "2027-02-10"}, {"2027-02-01", 31, "2027-02-28"},
		{"2028-02-10", 30, "2028-02-29"}, {"2027-12-31", 5, "2028-01-05"}, {"2027-04-30", 31, "2027-04-30"},
	} {
		from, _ := time.Parse(time.DateOnly, tt.from)
		if got := nextDueDate(from, tt.dueDay).Format(time.DateOnly); got != tt.want {
			t.Errorf("setelah %s tanggal %d: %s, seharusnya %s", tt.from, tt.dueDay, got, tt.want)
		}
	}
}
