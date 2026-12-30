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
	ID       int64         `json:"id"`
	Period   string        `json:"period"`
	Amount   int64         `json:"amount"`
	DueDate  string        `json:"due_date"`
	Status   string        `json:"status"`
	Payments []paymentJSON `json:"payments"`
}

// billing menyiapkan satu penyewa dengan satu tagihan yang jatuh tempo hari ini.
func billing(t *testing.T) (e adminEnv, tenant *client, leaseID int64, invoice invoiceJSON) {
	e = newAdmin(t)
	_, room := e.addUnit("Kos Melati", nil)
	account := e.addTenant("dimas@contoh.id")
	leaseID = data[created](e, 201, "POST", "/admin/leases", lease(account.ID, room, map[string]any{"start_date": day(0), "due_day": today().Day()})).ID
	list := data[[]invoiceJSON](e, 200, "GET", "/admin/invoices", nil)
	if len(list) == 0 {
		t.Fatal("tagihan pertama tidak dibuat")
	}
	return e, e.signIn("dimas@contoh.id", account.Password), leaseID, list[len(list)-1]
}

func cash(paidOn string, amount int64) map[string]any {
	return map[string]any{"method": "tunai", "amount": amount, "paid_on": paidOn, "note": ""}
}

func (c *client) sendProof(invoiceID int64) (int, string) {
	c.t.Helper()
	status, code, _ := c.uploadForm(fmt.Sprintf("/tenant/invoices/%d/payments", invoiceID), "proof", png, map[string]string{"paid_on": day(0), "amount": "750000"})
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
		e.exec("INSERT INTO leases (unit_id, tenant_id, start_date, monthly_rent, due_day, billing_start) VALUES ($1, $2, $3::text::date, 750000, $4, date_trunc('month', $5::text::date))", room, tenant.ID, start, dueDay, recorded)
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
		{"tanggal 31 memakai hari terakhir di bulan yang lebih pendek", "2027-01-31", "2027-01-31", 31, 7, "2027-04-23", "2027-01 31-01, 2027-02 28-02, 2027-03 31-03, 2027-04 30-04"},
		{"tahun kabisat", "2028-01-30", "2028-02-01", 30, 0, "2028-02-29", "2028-02 29-02"},
		{"dibayar di muka, ditagih mulai bulan depan", "2027-01-10", "2027-02-01", 10, 7, "2027-02-03", "2027-02 10-02"},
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
	e.want(409, "invoice_cancelled", "POST", path+"/payments", toJSON(cash(day(0), 400000)))
	if got, code := tenant.sendProof(invoice.ID); got != 409 || code != "invoice_cancelled" {
		t.Errorf("bukti untuk tagihan batal: %d %s", got, code)
	}
	e.want(204, "", "POST", path+"/restore", "{}")

	e.want(422, "invalid_input", "POST", path+"/payments", toJSON(cash(day(1), 400000)))
	paid := data[created](e, 201, "POST", path+"/payments", cash(day(0), 400000))
	e.want(409, "invoice_paid", "POST", path+"/payments", toJSON(cash(day(0), 400000)))
	e.want(409, "invoice_paid", "POST", path+"/cancel", "{}")
	tenant.want(404, "proof_not_found", "GET", fmt.Sprintf("/payments/%d/proof", paid.ID), "")
	tenant.want(200, "", "GET", fmt.Sprintf("/payments/%d/receipt", paid.ID), "")
	e.want(404, "invoice_not_found", "POST", "/admin/invoices/999/cancel", "{}")
	e.want(422, "invalid_input", "GET", "/admin/invoices?status=x&period=januari", "")
}

func TestPaymentsNeverExceedTheInvoice(t *testing.T) {
	e, _, _, invoice := billing(t)
	var wg sync.WaitGroup
	results := make(chan int, 8)
	for range cap(results) {
		wg.Go(func() {
			c := &client{t: t, handler: e.handler, cookie: e.cookie, headers: map[string]string{}}
			status, _, _ := c.do("POST", fmt.Sprintf("/admin/invoices/%d/payments", invoice.ID), toJSON(cash(day(0), 300000)))
			results <- status
		})
	}
	wg.Wait()
	close(results)
	won := 0
	for status := range results {
		if status == http.StatusCreated {
			won++
		} else if status != http.StatusUnprocessableEntity {
			t.Errorf("status %d", status)
		}
	}
	if won != 2 {
		t.Errorf("%d pembayaran Rp300.000 diterima untuk tagihan Rp750.000, seharusnya 2", won)
	}
}

func TestPartialPayments(t *testing.T) {
	e, tenant, leaseID, invoice := billing(t)
	path := fmt.Sprintf("/admin/invoices/%d", invoice.ID)
	mine := func() invoiceJSON {
		t.Helper()
		for _, v := range data[[]invoiceJSON](adminEnv{client: tenant}, 200, "GET", "/tenant/invoices", nil) {
			if v.ID == invoice.ID {
				return v
			}
		}
		t.Fatal("tagihan hilang")
		return invoiceJSON{}
	}
	first := data[created](e, 201, "POST", path+"/payments", map[string]any{"method": "transfer", "amount": 300000, "paid_on": day(0), "note": "Lewat WhatsApp"})
	if got := mine(); got.Status != "sebagian" || got.Paid != 300000 || got.Remaining != 450000 || got.Payments[0].Note != "Lewat WhatsApp" || got.Payments[0].HasProof {
		t.Fatalf("setelah bayar sebagian: %+v", got)
	}
	e.want(422, "invalid_input", "POST", path+"/payments", toJSON(cash(day(0), 450001)))
	e.want(409, "invoice_partly_paid", "POST", path+"/cancel", "{}")
	if rec := e.want(422, "invalid_input", "PUT", path, toJSON(map[string]any{"amount": 200000, "due_date": day(0)})); !strings.Contains(rec.Body.String(), "Rp300.000") {
		t.Errorf("pesan jumlah tagihan: %s", rec.Body)
	}

	// Penyewa mengirim sisa yang salah, lalu pemilik mengoreksi jumlahnya.
	send := func(amount string) (int, *invoiceJSON) {
		status, _, _ := tenant.uploadForm(fmt.Sprintf("/tenant/invoices/%d/payments", invoice.ID), "proof", png, map[string]string{"paid_on": day(0), "amount": amount})
		got := mine()
		return status, &got
	}
	for _, bad := range []string{"450001", "0", "", "abc"} {
		if status, _ := send(bad); status != 422 {
			t.Errorf("jumlah %q: %d", bad, status)
		}
	}
	status, got := send("400000")
	if status != 201 || got.Status != "menunggu" || got.Remaining != 450000 {
		t.Fatalf("kirim cicilan: %d %+v", status, got)
	}
	accept := fmt.Sprintf("/admin/payments/%d/accept", got.Payments[0].ID)
	e.want(409, "payment_pending", "POST", path+"/payments", toJSON(cash(day(0), 1)))
	e.want(422, "invalid_input", "POST", accept, `{"amount":450001}`)
	e.want(204, "", "POST", accept, `{"amount":150000,"note":"Yang masuk hanya 150 ribu"}`)
	if got := mine(); got.Status != "sebagian" || got.Remaining != 300000 {
		t.Errorf("setelah dikoreksi: %+v", got)
	}

	// Tagihan telat yang dibayar sebagian tetap telat, tapi ikut saringan "sebagian".
	e.want(204, "", "PUT", path, toJSON(map[string]any{"amount": 750000, "due_date": day(-2)}))
	for _, status := range []string{"telat", "sebagian"} {
		if list := data[[]invoiceJSON](e, 200, "GET", "/admin/invoices?status="+status, nil); len(list) != 1 || list[0].Status != "telat" {
			t.Errorf("saringan %s: %+v", status, list)
		}
	}
	if got := data[summaryJSON](e, 200, "GET", "/admin/summary", nil); got.OverdueAmount != 300000 {
		t.Errorf("tunggakan harus dihitung dari sisanya: %d", got.OverdueAmount)
	}

	last := data[created](e, 201, "POST", path+"/payments", cash(day(0), 300000))
	if got := mine(); got.Status != "lunas" || got.Remaining != 0 || len(got.Payments) != 3 {
		t.Errorf("setelah lunas: %+v", got)
	}
	left := func(id int64) int64 {
		t.Helper()
		p, err := db.New(e.pool).GetPayment(t.Context(), id)
		if err != nil {
			t.Fatal(err)
		}
		return p.RemainingAfter
	}
	if left(first.ID) != 450000 || left(last.ID) != 0 {
		t.Errorf("sisa di kwitansi: %d dan %d", left(first.ID), left(last.ID))
	}
	tenant.want(200, "", "GET", fmt.Sprintf("/payments/%d/receipt", first.ID), "")

	// Sewa berakhir: tagihan yang sudah dibayar tidak ikut dibatalkan.
	e.want(204, "", "POST", fmt.Sprintf("/admin/leases/%d/end", leaseID), toJSON(map[string]string{"end_date": day(0)}))
	if got := mine(); got.Status != "lunas" {
		t.Errorf("setelah pindah: %+v", got)
	}
}

func TestManualInvoices(t *testing.T) {
	e, tenant, leaseID, _ := billing(t)
	bill := func(change map[string]any) string {
		in := map[string]any{"lease_id": leaseID, "description": "Tunggakan lama", "amount": 450000, "due_date": day(-60)}
		for k, v := range change {
			in[k] = v
		}
		return toJSON(in)
	}
	for name, change := range map[string]map[string]any{
		"tanpa keterangan": {"description": " "}, "nol": {"amount": 0}, "terlalu lama": {"due_date": day(-4000)}, "tanpa sewa": {"lease_id": 0},
	} {
		if status, code, _ := e.do("POST", "/admin/invoices", bill(change)); status != 422 {
			t.Errorf("%s: %d %s", name, status, code)
		}
	}
	e.want(404, "lease_not_found", "POST", "/admin/invoices", bill(map[string]any{"lease_id": 999}))
	// Beberapa tagihan tambahan boleh ada di bulan yang sama.
	e.want(201, "", "POST", "/admin/invoices", bill(nil))
	e.want(201, "", "POST", "/admin/invoices", bill(map[string]any{"description": "Listrik", "due_date": day(0)}))
	list := data[[]invoiceJSON](e, 200, "GET", "/admin/invoices?q=TUNGGAKAN", nil)
	if len(list) != 1 || list[0].Status != "telat" || list[0].Description != "Tunggakan lama" || list[0].Period != day(-60)[:7] {
		t.Errorf("pencarian: %+v", list)
	}
	if got := data[[]invoiceJSON](adminEnv{client: tenant}, 200, "GET", "/tenant/invoices", nil); len(got) < 3 {
		t.Errorf("penyewa tidak melihat tagihan tambahan: %+v", got)
	}
	if got := data[[]invoiceJSON](e, 200, "GET", "/admin/invoices?type=kontrakan", nil); len(got) != 0 {
		t.Errorf("saringan jenis properti: %+v", got)
	}
	e.want(422, "invalid_input", "GET", "/admin/invoices?type=hotel", "")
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
