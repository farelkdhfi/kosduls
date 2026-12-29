package server

import (
	"fmt"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/xuri/excelize/v2"

	"kosduls/backend/internal/db"
)

const maxReportMonths = 24

type monthJSON struct {
	Month    string `json:"month"`
	Income   int64  `json:"income"`
	Expenses int64  `json:"expenses"`
}

func monthsJSON(rows []db.ReportByMonthRow) []monthJSON {
	out := make([]monthJSON, len(rows))
	for i, r := range rows {
		out[i] = monthJSON{Month: r.Month.Time.Format("2006-01"), Income: r.Income, Expenses: r.Expenses}
	}
	return out
}

func thisMonth() time.Time { return today().AddDate(0, 0, 1-today().Day()) }

func (s *Server) summary(c *gin.Context) {
	ctx := c.Request.Context()
	if err := s.generateInvoices(ctx); err != nil {
		s.internalError(c, "buat tagihan", err)
		return
	}
	sum, err := s.queries.GetSummary(ctx)
	if err != nil {
		s.internalError(c, "ambil ringkasan", err)
		return
	}
	months, err := s.queries.ReportByMonth(ctx, db.ReportByMonthParams{
		FirstMonth: pgtype.Date{Time: thisMonth().AddDate(0, -5, 0), Valid: true},
		LastMonth:  pgtype.Date{Time: thisMonth(), Valid: true},
	})
	if err != nil {
		s.internalError(c, "ambil laporan bulanan", err)
		return
	}
	respondData(c, http.StatusOK, gin.H{
		"units": sum.Units, "occupied": sum.Occupied, "maintenance": sum.Maintenance,
		"overdue_count": sum.OverdueCount, "overdue_amount": sum.OverdueAmount,
		"pending_payments": sum.PendingPayments, "new_inquiries": sum.NewInquiries, "new_complaints": sum.NewComplaints,
		"months": monthsJSON(months),
	})
}

// reportRange membaca from, to, dan property_id yang dipakai laporan dan unduhan.
func reportRange(c *gin.Context) (db.ReportByMonthParams, bool) {
	f := checker{}
	p := db.ReportByMonthParams{FirstMonth: f.month("from", c.Query("from")), LastMonth: f.month("to", c.Query("to"))}
	f.require(p.FirstMonth.Valid, "from", "Pilih bulan awal.")
	f.require(p.LastMonth.Valid, "to", "Pilih bulan akhir.")
	if len(f) == 0 {
		f.require(!p.LastMonth.Time.Before(p.FirstMonth.Time), "to", "Bulan akhir tidak boleh sebelum bulan awal.")
		f.require(p.LastMonth.Time.Before(p.FirstMonth.Time.AddDate(0, maxReportMonths, 0)), "to", "Paling lama 24 bulan sekaligus.")
	}
	if raw := c.Query("property_id"); raw != "" {
		id, err := strconv.ParseInt(raw, 10, 64)
		f.require(err == nil && id > 0, "property_id", "Properti tidak dikenal.")
		p.PropertyID = pgtype.Int8{Int64: id, Valid: true}
	}
	return p, !f.failed(c)
}

func (s *Server) report(c *gin.Context) {
	params, ok := reportRange(c)
	if !ok {
		return
	}
	rows, err := s.queries.ReportByMonth(c.Request.Context(), params)
	if err != nil {
		s.internalError(c, "ambil laporan", err)
		return
	}
	respondData(c, http.StatusOK, monthsJSON(rows))
}

func (s *Server) exportReport(c *gin.Context) {
	params, ok := reportRange(c)
	if !ok {
		return
	}
	ctx := c.Request.Context()
	months, err := s.queries.ReportByMonth(ctx, params)
	if err != nil {
		s.internalError(c, "ambil laporan", err)
		return
	}
	details, err := s.queries.ReportTransactions(ctx, db.ReportTransactionsParams{
		PropertyID: params.PropertyID, FirstMonth: params.FirstMonth, LastMonth: params.LastMonth,
	})
	if err != nil {
		s.internalError(c, "ambil rincian laporan", err)
		return
	}
	file, err := reportWorkbook(months, details)
	if err != nil {
		s.internalError(c, "buat file laporan", err)
		return
	}
	name := fmt.Sprintf("laporan-kosduls-%s-sampai-%s.xlsx", params.FirstMonth.Time.Format("2006-01"), params.LastMonth.Time.Format("2006-01"))
	c.Header("Content-Disposition", `attachment; filename="`+name+`"`)
	c.Data(http.StatusOK, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", file)
}

// reportWorkbook membuat file Excel, bukan CSV. Pemisah kolom CSV tergantung
// pengaturan bahasa komputer, jadi sering berantakan saat dibuka. Selain itu,
// teks di sini tersimpan sebagai teks, jadi nama yang diawali "=" tidak
// dijalankan sebagai rumus.
func reportWorkbook(months []db.ReportByMonthRow, details []db.ReportTransactionsRow) ([]byte, error) {
	x := excelize.NewFile()
	defer x.Close()
	const summary, detail = "Ringkasan", "Rincian"

	rupiahFormat, dateFormat := `"Rp"#,##0;[Red]-"Rp"#,##0`, "dd-mm-yyyy"
	header, err1 := x.NewStyle(&excelize.Style{Font: &excelize.Font{Bold: true, Color: "FFFFFF"}, Fill: excelize.Fill{Type: "pattern", Pattern: 1, Color: []string{"16181D"}}})
	money, err2 := x.NewStyle(&excelize.Style{CustomNumFmt: &rupiahFormat})
	moneyBold, err3 := x.NewStyle(&excelize.Style{CustomNumFmt: &rupiahFormat, Font: &excelize.Font{Bold: true}})
	date, err4 := x.NewStyle(&excelize.Style{CustomNumFmt: &dateFormat})
	for _, err := range []error{err1, err2, err3, err4, x.SetSheetName("Sheet1", summary)} {
		if err != nil {
			return nil, err
		}
	}
	if _, err := x.NewSheet(detail); err != nil {
		return nil, err
	}

	// Kesalahan dikumpulkan supaya kode di bawah tetap mudah dibaca.
	var failed error
	do := func(err error) {
		if failed == nil {
			failed = err
		}
	}
	row := func(sheet string, n int, values ...any) { do(x.SetSheetRow(sheet, "A"+strconv.Itoa(n), &values)) }

	// Selisih dan total ditulis sebagai angka jadi, bukan rumus, karena sebagian
	// aplikasi di HP tidak menghitung rumus saat menampilkan file.
	var income, expenses int64
	row(summary, 1, "Bulan", "Pemasukan", "Pengeluaran", "Selisih")
	for i, m := range months {
		row(summary, i+2, fmt.Sprintf("%s %d", monthNames[m.Month.Time.Month()-1], m.Month.Time.Year()), m.Income, m.Expenses, m.Income-m.Expenses)
		income, expenses = income+m.Income, expenses+m.Expenses
	}
	last := len(months) + 1
	row(summary, last+1, "Total", income, expenses, income-expenses)
	do(x.SetCellStyle(summary, "B2", fmt.Sprintf("D%d", last), money))
	do(x.SetCellStyle(summary, fmt.Sprintf("A%d", last+1), fmt.Sprintf("D%d", last+1), moneyBold))
	do(x.SetCellStyle(summary, "A1", "D1", header))
	do(x.SetColWidth(summary, "A", "D", 20))

	row(detail, 1, "Tanggal", "Jenis", "Properti", "Keterangan", "Nomor kwitansi", "Jumlah")
	for i, d := range details {
		row(detail, i+2, d.HappenedOn.Time, d.Kind, d.PropertyName, d.Description, d.Reference, d.Amount)
	}
	if n := len(details) + 1; n > 1 {
		do(x.SetCellStyle(detail, "A2", fmt.Sprintf("A%d", n), date))
		do(x.SetCellStyle(detail, "F2", fmt.Sprintf("F%d", n), money))
		do(x.AutoFilter(detail, fmt.Sprintf("A1:F%d", n), nil))
	}
	do(x.SetCellStyle(detail, "A1", "F1", header))
	do(x.SetColWidth(detail, "A", "B", 14))
	do(x.SetColWidth(detail, "C", "C", 26))
	do(x.SetColWidth(detail, "D", "D", 44))
	do(x.SetColWidth(detail, "E", "F", 18))
	do(x.SetPanes(detail, &excelize.Panes{Freeze: true, YSplit: 1, TopLeftCell: "A2", ActivePane: "bottomLeft"}))
	if failed != nil {
		return nil, failed
	}
	buf, err := x.WriteToBuffer()
	if err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

func (s *Server) listActivity(c *gin.Context) {
	f := checker{}
	page := f.page(c)
	if f.failed(c) {
		return
	}
	rows, err := s.queries.ListActivity(c.Request.Context(), db.ListActivityParams{PageLimit: rowsPerPage, PageOffset: int32((page - 1) * rowsPerPage)})
	if err != nil {
		s.internalError(c, "ambil aktivitas", err)
		return
	}
	var total int64
	out := make([]gin.H, len(rows))
	for i, a := range rows {
		total = a.Total
		out[i] = gin.H{"id": a.ID, "action": a.Action, "entity_type": a.EntityType, "actor_name": a.ActorName, "subject": a.Subject, "created_at": a.CreatedAt.Time}
	}
	respondPage(c, out, page, rowsPerPage, total)
}
