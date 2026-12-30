package server

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/xuri/excelize/v2"

	"kosduls/backend/internal/db"
)

// reportData adalah isi file Excel. split memisahkan kos dan kontrakan menjadi
// kolom sendiri di sheet Ringkasan.
type reportData struct {
	filter   reportFilter
	split    bool
	months   []monthJSON
	units    []unitReportJSON
	invoices []db.ReportInvoicesRow
	payments []db.ReportPaymentsRow
	expenses []db.ReportExpensesRow
	rooms    []db.ListUnitsOverviewRow
}

func (s *Server) collectReport(ctx context.Context, f reportFilter) (reportData, error) {
	first, last := f.days()
	d := reportData{filter: f}
	var errs [6]error
	d.months, errs[0] = s.monthlyReport(ctx, f)
	d.units, errs[1] = s.unitReport(ctx, f)
	d.invoices, errs[2] = s.queries.ReportInvoices(ctx, db.ReportInvoicesParams{FirstDay: first, LastDay: last, PropertyType: f.kind, PropertyID: f.propertyID})
	d.payments, errs[3] = s.queries.ReportPayments(ctx, db.ReportPaymentsParams{FirstDay: first, LastDay: last, PropertyType: f.kind, PropertyID: f.propertyID})
	d.expenses, errs[4] = s.queries.ReportExpenses(ctx, db.ReportExpensesParams{FirstDay: first, LastDay: last, PropertyType: f.kind, PropertyID: f.propertyID})
	rooms, err := s.queries.ListUnitsOverview(ctx)
	errs[5] = err
	for _, u := range rooms {
		if (!f.kind.Valid || u.PropertyType == f.kind.PropertyType) && (!f.propertyID.Valid || u.PropertyID == f.propertyID.Int64) {
			d.rooms = append(d.rooms, u)
		}
	}
	return d, errors.Join(errs[:]...)
}

// sheetWriter menulis tabel ke Excel. Kesalahan dikumpulkan di err supaya kode
// yang memakainya tetap ringkas.
type sheetWriter struct {
	file                      *excelize.File
	title, header, bold       int
	money, moneyBold, dateFmt int
	err                       error
}

func (w *sheetWriter) do(err error) {
	if w.err == nil {
		w.err = err
	}
}

func (w *sheetWriter) style(s excelize.Style) int {
	id, err := w.file.NewStyle(&s)
	w.do(err)
	return id
}

func cell(column, row int) string {
	name, _ := excelize.CoordinatesToCellName(column, row)
	return name
}

// table menulis judul kolom dan isinya mulai dari baris row, lalu mengembalikan
// baris kosong berikutnya. Baris terakhir dicetak tebal kalau berisi total.
// Angka int64 ditulis sebagai rupiah.
func (w *sheetWriter) table(sheet string, row int, columns []string, rows [][]any, withTotal bool) int {
	for i, name := range columns {
		w.do(w.file.SetCellStr(sheet, cell(i+1, row), name))
	}
	w.do(w.file.SetCellStyle(sheet, cell(1, row), cell(len(columns), row), w.header))
	for r, values := range rows {
		last := withTotal && r == len(rows)-1
		for i, value := range values {
			at := cell(i+1, row+1+r)
			style := 0
			// Teks selalu disimpan sebagai teks, jadi nama yang diawali "=" tidak
			// dijalankan sebagai rumus.
			switch v := value.(type) {
			case string:
				w.do(w.file.SetCellStr(sheet, at, v))
				if last {
					style = w.bold
				}
			case int64:
				w.do(w.file.SetCellInt(sheet, at, v))
				style = w.money
				if last {
					style = w.moneyBold
				}
			case time.Time:
				w.do(w.file.SetCellValue(sheet, at, v))
				style = w.dateFmt
			default:
				w.do(w.file.SetCellValue(sheet, at, v))
			}
			if style != 0 {
				w.do(w.file.SetCellStyle(sheet, at, at, style))
			}
		}
	}
	return row + 1 + len(rows)
}

func (w *sheetWriter) heading(sheet string, row int, text string) {
	w.do(w.file.SetCellStr(sheet, cell(1, row), text))
	w.do(w.file.SetCellStyle(sheet, cell(1, row), cell(1, row), w.title))
}

func (w *sheetWriter) widths(sheet string, widths ...float64) {
	for i, width := range widths {
		name, _ := excelize.ColumnNumberToName(i + 1)
		w.do(w.file.SetColWidth(sheet, name, name, width))
	}
}

// list menulis satu sheet berisi satu tabel yang bisa disaring.
func (w *sheetWriter) list(sheet string, columns []string, rows [][]any, widths ...float64) {
	_, err := w.file.NewSheet(sheet)
	w.do(err)
	w.table(sheet, 1, columns, rows, false)
	w.widths(sheet, widths...)
	w.do(w.file.SetPanes(sheet, &excelize.Panes{Freeze: true, YSplit: 1, TopLeftCell: "A2", ActivePane: "bottomLeft"}))
	if len(rows) > 0 {
		w.do(w.file.AutoFilter(sheet, "A1:"+cell(len(columns), len(rows)+1), nil))
	}
}

func monthLabel(month string) string {
	t, _ := time.Parse("2006-01", month)
	return fmt.Sprintf("%s %d", monthNames[t.Month()-1], t.Year())
}

var statusLabels = map[string]string{
	"belum_bayar": "Belum bayar", "sebagian": "Bayar sebagian", "menunggu": "Menunggu diperiksa", "telat": "Telat", "lunas": "Lunas",
	"tersedia": "Kosong", "terisi": "Terisi", "perbaikan": "Diperbaiki", "gratis": "Gratis",
}

func (d reportData) scope() string {
	switch d.filter.kind.PropertyType {
	case db.PropertyTypeKos:
		return "kos"
	case db.PropertyTypeKontrakan:
		return "kontrakan"
	}
	return "kos dan kontrakan"
}

// summary menyusun ringkasan bulanan dan rekap satu periode. Total ditulis sebagai
// angka jadi, bukan rumus, karena sebagian aplikasi di HP tidak menghitung rumus
// saat menampilkan file.
func (d reportData) summary(w *sheetWriter, sheet string) {
	columns := []string{"Bulan", "Total tagihan", "Kas masuk", "Sisa tagihan", "Pengeluaran", "Surplus/defisit"}
	line := func(label string, m monthJSON) []any {
		t := m.total()
		return []any{label, t.Billed, t.Income, t.Remaining, t.Expenses, t.Income - t.Expenses}
	}
	if d.split {
		columns = []string{"Bulan", "Kas masuk kontrakan", "Kas masuk kos", "Total kas masuk", "Sisa tagihan", "Pengeluaran kontrakan", "Pengeluaran kos", "Pengeluaran umum", "Total pengeluaran", "Surplus/defisit"}
		line = func(label string, m monthJSON) []any {
			t := m.total()
			return []any{label, m.Kontrakan.Income, m.Kos.Income, t.Income, t.Remaining, m.Kontrakan.Expenses, m.Kos.Expenses, m.General.Expenses, t.Expenses, t.Income - t.Expenses}
		}
	}
	var total monthJSON
	rows := make([][]any, 0, len(d.months)+1)
	for _, m := range d.months {
		rows = append(rows, line(monthLabel(m.Month), m))
		total.Kos, total.Kontrakan, total.General = total.Kos.plus(m.Kos), total.Kontrakan.plus(m.Kontrakan), total.General.plus(m.General)
	}
	rows = append(rows, line("Total", total))

	w.heading(sheet, 1, "Laporan keuangan "+d.scope())
	w.do(w.file.SetCellStr(sheet, "A2", longDate(d.filter.first)+" sampai "+longDate(d.filter.last)))
	next := w.table(sheet, 4, columns, rows, true)

	w.heading(sheet, next+1, "Rekap periode ini")
	all := total.total()
	recap := func(label string, pick func(figures) int64) []any {
		if !d.split {
			return []any{label, pick(all)}
		}
		return []any{label, pick(total.Kontrakan), pick(total.Kos), pick(total.General), pick(all)}
	}
	recapColumns := []string{"Keterangan", "Jumlah"}
	if d.split {
		recapColumns = []string{"Keterangan", "Kontrakan", "Kos", "Umum", "Total gabungan"}
	}
	w.table(sheet, next+2, recapColumns, [][]any{
		recap("Total tagihan", func(f figures) int64 { return f.Billed }),
		recap("Total kas masuk", func(f figures) int64 { return f.Income }),
		recap("Total sisa tagihan", func(f figures) int64 { return f.Remaining }),
		recap("Total pengeluaran", func(f figures) int64 { return f.Expenses }),
		recap("Laba bersih", func(f figures) int64 { return f.Income - f.Expenses }),
	}, true)
	w.widths(sheet, 22, 20, 20, 20, 20, 22, 20, 20, 20, 20)
}

// workbook membuat file Excel, bukan CSV, karena pemisah kolom CSV tergantung
// pengaturan bahasa komputer dan sering berantakan saat dibuka.
func (d reportData) workbook() ([]byte, error) {
	w := &sheetWriter{file: excelize.NewFile()}
	defer w.file.Close()
	rupiahFormat, dateFormat := `"Rp"#,##0;[Red]-"Rp"#,##0`, "dd-mm-yyyy"
	w.title = w.style(excelize.Style{Font: &excelize.Font{Bold: true, Size: 14}})
	w.bold = w.style(excelize.Style{Font: &excelize.Font{Bold: true}})
	w.header = w.style(excelize.Style{Font: &excelize.Font{Bold: true, Color: "FFFFFF"}, Fill: excelize.Fill{Type: "pattern", Pattern: 1, Color: []string{"16181D"}}})
	w.money = w.style(excelize.Style{CustomNumFmt: &rupiahFormat})
	w.moneyBold = w.style(excelize.Style{CustomNumFmt: &rupiahFormat, Font: &excelize.Font{Bold: true}})
	w.dateFmt = w.style(excelize.Style{CustomNumFmt: &dateFormat})

	const summary = "Ringkasan"
	w.do(w.file.SetSheetName("Sheet1", summary))
	d.summary(w, summary)

	var rows [][]any
	for _, u := range d.units {
		rows = append(rows, []any{u.Name, u.PropertyName, u.Category, u.Billed, u.Income, u.Remaining})
	}
	w.list("Per unit", []string{"Unit", "Properti", "Jenis unit", "Total tagihan", "Kas masuk", "Sisa tagihan"}, rows, 18, 26, 20, 18, 18, 18)

	rows = nil
	for _, v := range d.invoices {
		rows = append(rows, []any{v.DueDate.Time, invoiceTitle(v.Description, v.Period.Time), v.UnitName, v.PropertyName, v.TenantName, v.Amount, v.Paid, v.Remaining, statusLabels[v.Status]})
	}
	w.list("Daftar tagihan", []string{"Jatuh tempo", "Tagihan", "Unit", "Properti", "Penyewa", "Jumlah", "Sudah dibayar", "Sisa", "Status"}, rows, 14, 28, 18, 26, 28, 18, 18, 18, 20)

	rows = nil
	for _, p := range d.payments {
		method := map[db.PaymentMethod]string{db.PaymentMethodTransfer: "Transfer", db.PaymentMethodTunai: "Tunai"}[p.Method]
		rows = append(rows, []any{p.PaidOn.Time, invoiceTitle(p.Description, p.Period.Time), p.UnitName, p.PropertyName, p.TenantName, p.Amount, method, p.ReceiptNumber, p.Note})
	}
	w.list("Pemasukan", []string{"Tanggal", "Untuk", "Unit", "Properti", "Penyewa", "Jumlah", "Cara bayar", "Nomor kwitansi", "Catatan"}, rows, 14, 28, 18, 26, 28, 18, 14, 18, 36)

	rows = nil
	for _, e := range d.expenses {
		rows = append(rows, []any{e.SpentOn.Time, e.PropertyName, e.Category, e.Description, e.Amount})
	}
	w.list("Pengeluaran", []string{"Tanggal", "Properti", "Untuk apa", "Keterangan", "Jumlah"}, rows, 14, 26, 22, 44, 18)

	rows = nil
	for _, u := range d.rooms {
		dueDay := ""
		if u.DueDay.Valid && u.MonthlyRent.Int64 > 0 {
			dueDay = fmt.Sprintf("Tanggal %d", u.DueDay.Int16)
		}
		rows = append(rows, []any{u.Name, u.PropertyName, u.Category, u.MonthlyPrice, statusLabels[occupancy(u)], u.TenantName.String, dueDay, u.Arrears})
	}
	w.list("Data unit", []string{"Unit", "Properti", "Jenis unit", "Harga per bulan", "Status", "Penyewa", "Jatuh tempo", "Tunggakan"}, rows, 18, 26, 20, 18, 14, 28, 16, 18)

	if w.err != nil {
		return nil, w.err
	}
	buf, err := w.file.WriteToBuffer()
	if err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}
