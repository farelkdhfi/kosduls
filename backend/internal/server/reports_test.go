package server

import (
	"bytes"
	"fmt"
	"strings"
	"testing"

	"github.com/xuri/excelize/v2"
)

type summaryJSON struct {
	Units           int64       `json:"units"`
	Occupied        int64       `json:"occupied"`
	OverdueCount    int64       `json:"overdue_count"`
	OverdueAmount   int64       `json:"overdue_amount"`
	PendingPayments int64       `json:"pending_payments"`
	Months          []monthJSON `json:"months"`
}

func expense(change map[string]any) map[string]any {
	e := map[string]any{"property_id": nil, "category": "Listrik", "description": "", "amount": 200000, "spent_on": day(0)}
	for k, v := range change {
		e[k] = v
	}
	return e
}

func TestSummaryAndReport(t *testing.T) {
	e, tenant, leaseID, invoice := billing(t)
	other, _ := e.addUnit("Kos Cemara", nil)
	summary := func() summaryJSON {
		t.Helper()
		return data[summaryJSON](e, 200, "GET", "/admin/summary", nil)
	}
	if got := summary(); got.Units != 2 || got.Occupied != 1 || len(got.Months) != 6 || got.Months[5].Kos.Income != 0 {
		t.Errorf("ringkasan awal: %+v", got)
	}

	tenant.sendProof(invoice.ID)
	if got := summary(); got.PendingPayments != 1 || got.Months[5].Kos.Income != 0 {
		t.Errorf("bukti yang belum diterima tidak boleh dihitung sebagai pemasukan: %+v", got)
	}
	payment := data[[]created](e, 200, "GET", "/admin/payments", nil)[0]
	e.want(204, "", "POST", fmt.Sprintf("/admin/payments/%d/accept", payment.ID), "{}")
	e.exec("INSERT INTO invoices (lease_id, period, amount, due_date) VALUES ($1, '2020-01-01', 300000, '2020-01-05')", leaseID)
	data[created](e, 201, "POST", "/admin/expenses", expense(nil))
	data[created](e, 201, "POST", "/admin/expenses", expense(map[string]any{"property_id": other, "amount": 50000, "description": "=1+1"}))

	got := summary()
	current := got.Months[5]
	if got.OverdueCount != 1 || got.OverdueAmount != 300000 || current.Kos.Income != 750000 || current.Kos.Expenses != 50000 || current.General.Expenses != 200000 {
		t.Errorf("ringkasan akhir: %+v", got)
	}

	type reportJSON struct {
		Months []monthJSON      `json:"months"`
		Units  []unitReportJSON `json:"units"`
	}
	period := "?from=" + thisMonth().AddDate(0, -1, 0).Format("2006-01-02") + "&to=" + day(0)
	all := data[reportJSON](e, 200, "GET", "/admin/reports"+period, nil)
	if len(all.Months) != 2 || all.Months[0] != (monthJSON{Month: all.Months[0].Month}) || all.Months[1] != current {
		t.Errorf("laporan: %+v", all.Months)
	}
	if len(all.Units) != 2 || all.Units[0].Income+all.Units[1].Income != 750000 {
		t.Errorf("laporan per unit: %+v", all.Units)
	}
	one := data[reportJSON](e, 200, "GET", fmt.Sprintf("/admin/reports%s&property_id=%d", period, other), nil)
	if one.Months[1].total() != (figures{Expenses: 50000}) || len(one.Units) != 1 {
		t.Errorf("laporan satu properti: %+v", one)
	}
	// Pengeluaran umum bukan milik kos maupun kontrakan.
	kos := data[reportJSON](e, 200, "GET", "/admin/reports"+period+"&type=kos", nil)
	if kos.Months[1].General.Expenses != 0 || kos.Months[1].Kos != current.Kos {
		t.Errorf("laporan kos saja: %+v", kos.Months)
	}
	kontrakan := data[reportJSON](e, 200, "GET", "/admin/reports"+period+"&type=kontrakan", nil)
	if kontrakan.Months[1].total() != (figures{}) || len(kontrakan.Units) != 0 {
		t.Errorf("laporan kontrakan saja: %+v", kontrakan)
	}
	// Periode bebas dipotong tepat di tanggalnya, bukan di bulannya.
	if today().Day() > 1 {
		until := data[reportJSON](e, 200, "GET", "/admin/reports?from="+thisMonth().Format("2006-01-02")+"&to="+day(-1), nil)
		if until.Months[0].total().Income != 0 {
			t.Errorf("transaksi hari ini ikut laporan sampai kemarin: %+v", until.Months)
		}
	}

	open := func(query string) *excelize.File {
		t.Helper()
		rec := e.want(200, "", "GET", "/admin/reports/export"+query, "")
		x, err := excelize.OpenReader(bytes.NewReader(rec.Body.Bytes()))
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { x.Close() })
		return x
	}
	sheet := func(x *excelize.File, name string) [][]string {
		t.Helper()
		rows, err := x.GetRows(name)
		if err != nil {
			t.Fatal(err)
		}
		return rows
	}
	x := open(period)
	if got := strings.Join(x.GetSheetList(), ","); got != "Ringkasan,Per unit,Daftar tagihan,Pemasukan,Pengeluaran,Data unit" {
		t.Errorf("sheet: %s", got)
	}
	if rows := sheet(x, "Ringkasan"); rows[6][0] != "Total" || rows[6][2] != "Rp750,000" || rows[6][5] != "Rp500,000" || rows[14][1] != "Rp500,000" {
		t.Errorf("ringkasan gabungan: %q", rows)
	}
	if rows := sheet(open(period+"&split=1"), "Ringkasan"); rows[3][1] != "Kas masuk kontrakan" || rows[6][2] != "Rp750,000" || rows[6][7] != "Rp200,000" || rows[14][2] != "Rp700,000" || rows[14][4] != "Rp500,000" {
		t.Errorf("ringkasan terpisah: %q", rows)
	}
	if rows := sheet(x, "Pemasukan"); len(rows) != 2 || rows[1][5] != "Rp750,000" || !strings.HasPrefix(rows[1][7], "KWT-") {
		t.Errorf("pemasukan: %q", rows)
	}
	rows := sheet(x, "Pengeluaran")
	if formula, _ := x.GetCellFormula("Pengeluaran", "D3"); formula != "" || len(rows) != 3 || rows[2][1] != "Kos Cemara" || rows[2][3] != "=1+1" {
		t.Errorf("teks dari pengguna menjadi rumus: %q %q", formula, rows)
	}
	if rows := sheet(x, "Data unit"); len(rows) != 3 || rows[2][5] != "Dimas" || rows[2][7] != "Rp300,000" {
		t.Errorf("data unit: %q", rows)
	}

	for _, bad := range []string{"", "?from=2027-02-01&to=2027-01-31", "?from=2020-01-01&to=2027-01-01", "?from=x&to=2027-01-01", "?from=2027-01-01&to=2027-01-31&property_id=x", "?from=2027-01-01&to=2027-01-31&type=x"} {
		e.want(422, "invalid_input", "GET", "/admin/reports"+bad, "")
	}
}

func TestExpenses(t *testing.T) {
	e := newAdmin(t)
	id := data[created](e, 201, "POST", "/admin/expenses", expense(nil)).ID
	path := fmt.Sprintf("/admin/expenses/%d", id)
	for name, change := range map[string]map[string]any{
		"tanpa kategori": {"category": ""}, "jumlah nol": {"amount": 0}, "besok": {"spent_on": day(1)}, "properti asing": {"property_id": 999},
	} {
		if status, code, _ := e.do("POST", "/admin/expenses", toJSON(expense(change))); status != 422 {
			t.Errorf("%s: %d %s", name, status, code)
		}
	}
	e.want(204, "", "PUT", path, toJSON(expense(map[string]any{"category": "Air", "amount": 90000})))
	rec := e.want(200, "", "GET", "/admin/expenses?month="+thisMonth().Format("2006-01"), "")
	if !strings.Contains(rec.Body.String(), `"category":"Air"`) || !strings.Contains(rec.Body.String(), `"total_amount":90000`) {
		t.Errorf("daftar: %s", rec.Body)
	}
	if list := data[[]created](e, 200, "GET", "/admin/expenses?month=2020-01", nil); len(list) != 0 {
		t.Errorf("saringan bulan tidak jalan: %+v", list)
	}
	for kind, want := range map[string]int{"umum": 1, "kos": 0, "": 1} {
		if list := data[[]created](e, 200, "GET", "/admin/expenses?type="+kind, nil); len(list) != want {
			t.Errorf("saringan %q: %+v", kind, list)
		}
	}
	e.want(204, "", "DELETE", path, "")
	e.want(404, "expense_not_found", "DELETE", path, "")
	e.want(404, "expense_not_found", "PUT", path, toJSON(expense(nil)))
}

func TestActivityNamesWhatChanged(t *testing.T) {
	e, tenant, leaseID, invoice := billing(t)
	tenant.sendProof(invoice.ID)
	e.want(204, "", "POST", fmt.Sprintf("/admin/leases/%d/end", leaseID), toJSON(map[string]string{"end_date": day(0)}))
	type entry struct {
		Action  string `json:"action"`
		Entity  string `json:"entity_type"`
		Actor   string `json:"actor_name"`
		Subject string `json:"subject"`
	}
	got := data[[]entry](e, 200, "GET", "/admin/activity", nil)
	month := strings.Join([]string{invoice.Period[5:], invoice.Period[:4]}, "-")
	want := []entry{{"end", "lease", "Pemilik", "Dimas, Kamar 1"}, {"submit", "payment", "Dimas", "Dimas, " + month}, {"create", "lease", "Pemilik", "Dimas, Kamar 1"}}
	for i, w := range want {
		if got[i] != w {
			t.Errorf("aktivitas %d = %+v, seharusnya %+v", i, got[i], w)
		}
	}
}
