package server

import (
	"fmt"
	"net/http"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	"kosduls/backend/internal/db"
)

// signIn masuk sebagai penyewa dan mengganti password awalnya.
func (e adminEnv) signIn(email, password string) *client {
	e.t.Helper()
	c := &client{t: e.t, handler: e.handler, headers: map[string]string{}}
	c.want(200, "", "POST", "/auth/login", credentials(email, password))
	c.want(200, "", "PUT", "/auth/password", toJSON(map[string]string{"current_password": password, "new_password": goodPassword}))
	return c
}

func (e adminEnv) exec(sql string, args ...any) {
	e.t.Helper()
	if _, err := e.pool.Exec(e.t.Context(), sql, args...); err != nil {
		e.t.Fatal(err)
	}
}

type tenantInvoice struct {
	ID       int64               `json:"id"`
	Period   string              `json:"period"`
	Amount   int64               `json:"amount"`
	DueDate  string              `json:"due_date"`
	Status   string              `json:"status"`
	Payments []tenantPaymentJSON `json:"payments"`
}

// billing menyiapkan satu penyewa dengan satu tagihan yang jatuh tempo hari ini.
func billing(t *testing.T) (e adminEnv, tenant *client, leaseID int64, invoice invoiceJSON) {
	e = newAdmin(t)
	_, room := e.addUnit("Kos Melati", nil)
	account := e.addTenant("dimas@contoh.id")
	leaseID = data[created](e, 201, "POST", "/admin/leases", lease(account.ID, room, map[string]any{"start_date": day(0), "due_day": min(today().Day(), 28)})).ID
	list := data[[]invoiceJSON](e, 200, "GET", "/admin/invoices", nil)
	if len(list) == 0 {
		t.Fatal("tagihan pertama tidak dibuat")
	}
	return e, e.signIn("dimas@contoh.id", account.Password), leaseID, list[len(list)-1]
}

func (c *client) sendProof(invoiceID int64) (int, string) {
	c.t.Helper()
	status, code, _ := c.uploadForm(fmt.Sprintf("/tenant/invoices/%d/payments", invoiceID), "proof", png, map[string]string{"paid_on": day(0)})
	return status, code
}

func TestInvoiceGeneration(t *testing.T) {
	e := newAdmin(t)
	_, room := e.addUnit("Kos Melati", nil)
	tenant := e.addTenant("dimas@contoh.id")
	generated := func(start, recorded string, dueDay, lead int, today string) string {
		t.Helper()
		e.exec("DELETE FROM invoices")
		e.exec("DELETE FROM leases")
		e.exec("UPDATE settings SET invoice_lead_days = $1", lead)
		e.exec("INSERT INTO leases (unit_id, tenant_id, start_date, monthly_rent, due_day, created_at) VALUES ($1, $2, $3::text::date, 750000, $4, ($5::text || ' 12:00+07')::timestamptz)", room, tenant.ID, start, dueDay, recorded)
		now, _ := time.Parse(time.DateOnly, today)
		for range 2 { // Dijalankan dua kali untuk memastikan tidak dobel.
			if err := db.New(e.pool).GenerateInvoices(t.Context(), pgtype.Date{Time: now, Valid: true}); err != nil {
				t.Fatal(err)
			}
		}
		rows, err := e.pool.Query(t.Context(), "SELECT to_char(period, 'YYYY-MM') || ' ' || to_char(due_date, 'DD-MM') || CASE WHEN amount <> 750000 THEN ' ' || amount ELSE '' END FROM invoices ORDER BY period")
		if err != nil {
			t.Fatal(err)
		}
		defer rows.Close()
		var out []string
		for rows.Next() {
			var s string
			if err := rows.Scan(&s); err != nil {
				t.Fatal(err)
			}
			out = append(out, s)
		}
		return strings.Join(out, ", ")
	}

	for _, tt := range []struct {
		name, start, recorded string
		dueDay, lead          int
		today, want           string
	}{
		{"tagihan pertama jatuh tempo di tanggal masuk", "2027-01-20", "2027-01-20", 5, 7, "2027-01-20", "2027-01 20-01 290000"},
		{"bulan berikutnya muncul 7 hari sebelumnya", "2027-01-20", "2027-01-20", 5, 7, "2027-01-29", "2027-01 20-01 290000, 2027-02 05-02"},
		{"belum muncul 8 hari sebelumnya", "2027-01-20", "2027-01-20", 5, 7, "2027-01-28", "2027-01 20-01 290000"},
		{"tanpa jeda muncul tepat di hari jatuh tempo", "2027-01-01", "2027-01-01", 10, 0, "2027-02-10", "2027-01 10-01, 2027-02 10-02"},
		{"sewa lama tidak menimbulkan tunggakan bertahun-tahun", "2024-03-10", "2027-01-15", 10, 7, "2027-01-15", "2027-01 10-01"},
		{"tidak ada yang membuka selama tiga bulan", "2027-01-05", "2027-01-05", 5, 7, "2027-04-01", "2027-01 05-01, 2027-02 05-02, 2027-03 05-03, 2027-04 05-04"},
		{"penyewa baru masuk bulan depan", "2027-02-20", "2027-01-15", 20, 7, "2027-01-15", ""},
		{"masuk akhir bulan tidak membayar dua bulan penuh", "2026-12-29", "2026-12-29", 5, 7, "2026-12-29", "2026-12 29-12 73000, 2027-01 05-01"},
		{"masuk tanggal 31 mengikuti tanggal masuk", "2027-01-31", "2027-01-31", 28, 7, "2027-02-21", "2027-01 31-01, 2027-02 28-02"},
		{"masuk tanggal 1 tetap penuh", "2027-01-01", "2027-01-01", 5, 7, "2027-01-01", "2027-01 05-01"},
		{"Februari", "2027-01-28", "2027-01-28", 28, 7, "2027-02-28", "2027-01 28-01, 2027-02 28-02"},
	} {
		if got := generated(tt.start, tt.recorded, tt.dueDay, tt.lead, tt.today); got != tt.want {
			t.Errorf("%s:\n  dapat      %q\n  seharusnya %q", tt.name, got, tt.want)
		}
	}
}

func TestTransferProofFlow(t *testing.T) {
	e, tenant, _, invoice := billing(t)
	mine := func() tenantInvoice {
		t.Helper()
		list := data[[]tenantInvoice](adminEnv{client: tenant}, 200, "GET", "/tenant/invoices", nil)
		return list[len(list)-1]
	}
	if got := mine(); got.Status != "belum_bayar" || got.Amount != 750000 || len(got.Payments) != 0 {
		t.Fatalf("tagihan awal: %+v", got)
	}

	if status, code := tenant.sendProof(invoice.ID); status != 201 {
		t.Fatalf("kirim bukti: %d %s", status, code)
	}
	if status, code := tenant.sendProof(invoice.ID); status != 409 || code != "payment_pending" {
		t.Errorf("bukti kedua: %d %s", status, code)
	}
	if len(e.photos.files) != 1 {
		t.Errorf("file di penyimpanan: %v", e.photos.files)
	}
	payment := mine().Payments[0]
	proof, receipt := fmt.Sprintf("/payments/%d/proof", payment.ID), fmt.Sprintf("/payments/%d/receipt", payment.ID)
	tenant.want(409, "receipt_unavailable", "GET", receipt, "")
	e.want(409, "payment_pending", "POST", fmt.Sprintf("/admin/invoices/%d/cancel", invoice.ID), "{}")
	e.want(409, "payment_pending", "PUT", fmt.Sprintf("/admin/invoices/%d", invoice.ID), toJSON(map[string]any{"amount": 1, "due_date": day(0)}))

	// Ditolak: alasannya wajib, lalu penyewa bisa mengirim ulang.
	review := fmt.Sprintf("/admin/payments/%d", payment.ID)
	e.want(422, "invalid_input", "POST", review+"/reject", `{"reason":" "}`)
	e.want(204, "", "POST", review+"/reject", `{"reason":"Foto buram"}`)
	if got := mine(); got.Status != "belum_bayar" || *got.Payments[0].RejectReason != "Foto buram" {
		t.Errorf("setelah ditolak: %+v", got)
	}
	e.want(409, "already_reviewed", "POST", review+"/accept", "{}")

	if status, code := tenant.sendProof(invoice.ID); status != 201 {
		t.Fatalf("kirim ulang: %d %s", status, code)
	}
	second := mine().Payments[0]
	e.want(204, "", "POST", fmt.Sprintf("/admin/payments/%d/accept", second.ID), "{}")
	if got := mine(); got.Status != "lunas" {
		t.Errorf("setelah diterima: %+v", got)
	}
	receipt = fmt.Sprintf("/payments/%d/receipt", second.ID)
	for _, c := range []*client{tenant, e.client} {
		rec := c.want(200, "", "GET", receipt, "")
		if !strings.HasPrefix(rec.Body.String(), "%PDF-") || !strings.Contains(rec.Header().Get("Content-Disposition"), "KWT-") {
			t.Error("kwitansi bukan PDF yang benar")
		}
	}
	if rec := tenant.want(200, "", "GET", proof, ""); rec.Body.String() != "isi foto-1" || rec.Header().Get("Cache-Control") != "no-store" {
		t.Errorf("bukti: %q, cache %q", rec.Body, rec.Header().Get("Cache-Control"))
	}

	// Pemilik salah menerima: tagihannya terbuka lagi dan kwitansinya batal.
	e.want(204, "", "POST", fmt.Sprintf("/admin/payments/%d/reject", second.ID), `{"reason":"Ternyata belum masuk"}`)
	tenant.want(409, "receipt_unavailable", "GET", receipt, "")
	if got := mine(); got.Status != "belum_bayar" {
		t.Errorf("setelah dibatalkan: %+v", got)
	}
}

func TestTenantsCannotSeeEachOther(t *testing.T) {
	e, tenant, _, invoice := billing(t)
	tenant.sendProof(invoice.ID)
	other := e.addTenant("sari@contoh.id")
	stranger := e.signIn("sari@contoh.id", other.Password)

	if list := data[[]tenantInvoice](adminEnv{client: stranger}, 200, "GET", "/tenant/invoices", nil); len(list) != 0 {
		t.Errorf("melihat tagihan orang lain: %+v", list)
	}
	payments := data[[]struct {
		ID int64 `json:"id"`
	}](e, 200, "GET", "/admin/payments?status=menunggu", nil)
	stranger.want(404, "payment_not_found", "GET", fmt.Sprintf("/payments/%d/proof", payments[0].ID), "")
	stranger.want(404, "payment_not_found", "GET", fmt.Sprintf("/payments/%d/receipt", payments[0].ID), "")
	if status, code := stranger.sendProof(invoice.ID); status != 404 || code != "invoice_not_found" {
		t.Errorf("mengirim bukti ke tagihan orang lain: %d %s", status, code)
	}
	stranger.want(403, "forbidden", "POST", fmt.Sprintf("/admin/payments/%d/accept", payments[0].ID), "{}")
}

func TestCashAndInvoiceChanges(t *testing.T) {
	e, tenant, _, invoice := billing(t)
	path := fmt.Sprintf("/admin/invoices/%d", invoice.ID)
	status := func() string {
		t.Helper()
		list := data[[]invoiceJSON](e, 200, "GET", "/admin/invoices", nil)
		return list[len(list)-1].Status
	}

	e.want(204, "", "PUT", path, toJSON(map[string]any{"amount": 400000, "due_date": day(-3)}))
	if status() != "telat" {
		t.Errorf("status = %s, seharusnya telat", status())
	}
	e.want(204, "", "POST", path+"/cancel", "{}")
	if list := data[[]tenantInvoice](adminEnv{client: tenant}, 200, "GET", "/tenant/invoices", nil); len(list) > 0 && list[len(list)-1].ID == invoice.ID {
		t.Error("tagihan yang dibatalkan masih terlihat penyewa")
	}
	e.want(409, "invoice_cancelled", "POST", path+"/cash-payments", toJSON(map[string]string{"paid_on": day(0)}))
	if got, code := tenant.sendProof(invoice.ID); got != 409 || code != "invoice_cancelled" {
		t.Errorf("bukti untuk tagihan batal: %d %s", got, code)
	}
	e.want(204, "", "POST", path+"/restore", "{}")

	e.want(422, "invalid_input", "POST", path+"/cash-payments", toJSON(map[string]string{"paid_on": day(1)}))
	paid := data[created](e, 201, "POST", path+"/cash-payments", map[string]string{"paid_on": day(0)})
	e.want(409, "invoice_paid", "POST", path+"/cash-payments", toJSON(map[string]string{"paid_on": day(0)}))
	e.want(409, "invoice_paid", "POST", path+"/cancel", "{}")
	tenant.want(404, "proof_not_found", "GET", fmt.Sprintf("/payments/%d/proof", paid.ID), "")
	tenant.want(200, "", "GET", fmt.Sprintf("/payments/%d/receipt", paid.ID), "")
	e.want(404, "invoice_not_found", "POST", "/admin/invoices/999/cancel", "{}")
	e.want(422, "invalid_input", "GET", "/admin/invoices?status=x&period=januari", "")
}

func TestOnlyOnePaymentWinsAtTheSameTime(t *testing.T) {
	e, tenant, _, invoice := billing(t)
	var wg sync.WaitGroup
	results := make(chan int, 6)
	for i := range cap(results) {
		wg.Go(func() {
			if i%2 == 0 {
				c := &client{t: t, handler: e.handler, cookie: e.cookie, headers: map[string]string{}}
				status, _, _ := c.do("POST", fmt.Sprintf("/admin/invoices/%d/cash-payments", invoice.ID), toJSON(map[string]string{"paid_on": day(0)}))
				results <- status
				return
			}
			c := &client{t: t, handler: e.handler, cookie: tenant.cookie, headers: map[string]string{}}
			status, _ := c.sendProof(invoice.ID)
			results <- status
		})
	}
	wg.Wait()
	close(results)
	won := 0
	for status := range results {
		if status == http.StatusCreated {
			won++
		} else if status != http.StatusConflict {
			t.Errorf("status %d", status)
		}
	}
	if won != 1 {
		t.Errorf("%d pembayaran tercatat, seharusnya 1", won)
	}
}

func TestEndingLeaseCancelsLaterInvoices(t *testing.T) {
	e, _, leaseID, _ := billing(t)
	e.exec("DELETE FROM invoices")
	e.exec("UPDATE leases SET start_date = $1::text::date", day(-40))
	add := func(period, due string) {
		e.exec("INSERT INTO invoices (lease_id, period, amount, due_date) VALUES ($1, $2::text::date, 1, $3::text::date)", leaseID, period, due)
	}
	add("2020-01-01", day(-10))
	add("2020-02-01", day(5))
	e.want(204, "", "POST", fmt.Sprintf("/admin/leases/%d/end", leaseID), toJSON(map[string]string{"end_date": day(0)}))
	var late, later bool
	err := e.pool.QueryRow(t.Context(), `SELECT bool_or(is_cancelled) FILTER (WHERE period = '2020-01-01'), bool_or(is_cancelled) FILTER (WHERE period = '2020-02-01') FROM invoices`).Scan(&late, &later)
	if err != nil {
		t.Fatal(err)
	}
	if late || !later {
		t.Errorf("tunggakan dibatalkan = %v, tagihan setelah keluar dibatalkan = %v", late, later)
	}
}

func TestBankSettings(t *testing.T) {
	e := newAdmin(t)
	e.want(204, "", "PUT", "/admin/settings", `{"whatsapp":"","default_due_day":null,"default_deposit":0,"invoice_lead_days":3,"bank_name":"BCA","bank_account_number":"123-456 7890","bank_account_name":"Rina"}`)
	if rec := e.want(200, "", "GET", "/admin/settings", ""); !strings.Contains(rec.Body.String(), `"bank_account_number":"1234567890"`) {
		t.Errorf("rekening: %s", rec.Body)
	}
	if rec := e.want(200, "", "GET", "/site", ""); strings.Contains(rec.Body.String(), "bank") {
		t.Error("nomor rekening terlihat pengunjung")
	}
	e.want(422, "invalid_input", "PUT", "/admin/settings", `{"whatsapp":"","default_due_day":null,"default_deposit":0,"bank_name":"BCA"}`)
	e.want(422, "invalid_input", "PUT", "/admin/settings", `{"whatsapp":"","default_due_day":null,"default_deposit":0,"invoice_lead_days":40}`)
}

func TestMoneyInWords(t *testing.T) {
	for n, want := range map[int64]string{
		11: "sebelas", 15: "lima belas", 21: "dua puluh satu", 100: "seratus", 110: "seratus sepuluh", 1000: "seribu", 1100: "seribu seratus",
		11000: "sebelas ribu", 750000: "tujuh ratus lima puluh ribu", 1000000: "satu juta", 1250000: "satu juta dua ratus lima puluh ribu",
		2001001: "dua juta seribu satu", 1000000000: "satu miliar",
	} {
		if got := inWords(n); got != want {
			t.Errorf("inWords(%d) = %q, seharusnya %q", n, got, want)
		}
	}
	if got := rupiah(1250000); got != "Rp1.250.000" {
		t.Error(got)
	}
	if got := rupiah(500); got != "Rp500" {
		t.Error(got)
	}
}
