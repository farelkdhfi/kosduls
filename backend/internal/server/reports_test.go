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
	if got := summary(); got.Units != 2 || got.Occupied != 1 || len(got.Months) != 6 || got.Months[5].Income != 0 {
		t.Errorf("ringkasan awal: %+v", got)
	}

	tenant.sendProof(invoice.ID)
	if got := summary(); got.PendingPayments != 1 || got.Months[5].Income != 0 {
		t.Errorf("bukti yang belum diterima tidak boleh dihitung sebagai pemasukan: %+v", got)
	}
	payment := data[[]created](e, 200, "GET", "/admin/payments", nil)[0]
	e.want(204, "", "POST", fmt.Sprintf("/admin/payments/%d/accept", payment.ID), "{}")
	e.exec("INSERT INTO invoices (lease_id, period, amount, due_date) VALUES ($1, '2020-01-01', 300000, '2020-01-05')", leaseID)
	data[created](e, 201, "POST", "/admin/expenses", expense(nil))
	data[created](e, 201, "POST", "/admin/expenses", expense(map[string]any{"property_id": other, "amount": 50000, "description": "=1+1"}))

	got := summary()
	current := got.Months[5]
	if got.OverdueCount != 1 || got.OverdueAmount != 300000 || current.Income != 750000 || current.Expenses != 250000 {
		t.Errorf("ringkasan akhir: %+v", got)
	}

	month := thisMonth().Format("2006-01")
	query := "?from=" + thisMonth().AddDate(0, -1, 0).Format("2006-01") + "&to=" + month
	all := data[[]monthJSON](e, 200, "GET", "/admin/reports"+query, nil)
	if len(all) != 2 || all[0] != (monthJSON{Month: all[0].Month}) || all[1] != current {
		t.Errorf("laporan: %+v", all)
	}
	one := data[[]monthJSON](e, 200, "GET", fmt.Sprintf("/admin/reports%s&property_id=%d", query, other), nil)
	if one[1].Income != 0 || one[1].Expenses != 50000 {
		t.Errorf("laporan satu properti: %+v", one)
	}

	rec := e.want(200, "", "GET", "/admin/reports/export"+query, "")
	x, err := excelize.OpenReader(bytes.NewReader(rec.Body.Bytes()))
	if err != nil {
		t.Fatal(err)
	}
	defer x.Close()
	rows, err := x.GetRows("Rincian")
	if err != nil || len(rows) != 4 {
		t.Fatalf("baris rincian = %d, err = %v", len(rows), err)
	}
	if !strings.HasPrefix(rows[1][4], "KWT-") || rows[1][5] != "Rp750,000" || rows[3][2] != "Kos Cemara" {
		t.Errorf("rincian: %q", rows)
	}
	if formula, _ := x.GetCellFormula("Rincian", "D4"); formula != "" || rows[3][3] != "Listrik: =1+1" {
		t.Errorf("teks dari pengguna menjadi rumus: %q %q", formula, rows[3][3])
	}
	if total, err := x.GetCellValue("Ringkasan", "D4"); err != nil || total != "Rp500,000" {
		t.Errorf("selisih total = %q, err = %v", total, err)
	}

	for _, bad := range []string{"", "?from=2027-02&to=2027-01", "?from=2020-01&to=2027-01", "?from=x&to=2027-01", "?from=2027-01&to=2027-01&property_id=x"} {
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
