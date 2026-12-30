package server

import (
	"context"
	"fmt"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgtype"

	"kosduls/backend/internal/db"
)

const maxReportMonths = 60

// figures adalah angka satu kelompok (kos, kontrakan, atau umum) dalam satu bulan.
type figures struct {
	Billed    int64 `json:"billed"`
	Income    int64 `json:"income"`
	Remaining int64 `json:"remaining"`
	Expenses  int64 `json:"expenses"`
}

func (a figures) plus(b figures) figures {
	return figures{a.Billed + b.Billed, a.Income + b.Income, a.Remaining + b.Remaining, a.Expenses + b.Expenses}
}

type monthJSON struct {
	Month     string  `json:"month"`
	Kos       figures `json:"kos"`
	Kontrakan figures `json:"kontrakan"`
	// Pengeluaran yang tidak terkait properti mana pun.
	General figures `json:"umum"`
}

func (m monthJSON) total() figures { return m.Kos.plus(m.Kontrakan).plus(m.General) }

type unitReportJSON struct {
	ID           int64           `json:"id"`
	Name         string          `json:"name"`
	Category     string          `json:"category"`
	PropertyName string          `json:"property_name"`
	PropertyType db.PropertyType `json:"property_type"`
	Billed       int64           `json:"billed"`
	Income       int64           `json:"income"`
	Remaining    int64           `json:"remaining"`
}

type reportFilter struct {
	first, last time.Time
	kind        db.NullPropertyType
	propertyID  pgtype.Int8
}

func (f reportFilter) days() (first, last pgtype.Date) {
	return pgtype.Date{Time: f.first, Valid: true}, pgtype.Date{Time: f.last, Valid: true}
}

func thisMonth() time.Time { return today().AddDate(0, 0, 1-today().Day()) }

// monthlyReport selalu memuat semua bulan dalam periodenya. Bulan tanpa transaksi
// bernilai nol.
func (s *Server) monthlyReport(ctx context.Context, f reportFilter) ([]monthJSON, error) {
	first, last := f.days()
	rows, err := s.queries.ReportByMonth(ctx, db.ReportByMonthParams{
		FirstDay: first, LastDay: last, PropertyID: f.propertyID,
		PropertyType: pgtype.Text{String: string(f.kind.PropertyType), Valid: f.kind.Valid},
	})
	if err != nil {
		return nil, err
	}
	var out []monthJSON
	position := map[string]int{}
	for m := f.first.AddDate(0, 0, 1-f.first.Day()); !m.After(f.last); m = m.AddDate(0, 1, 0) {
		position[m.Format("2006-01")] = len(out)
		out = append(out, monthJSON{Month: m.Format("2006-01")})
	}
	for _, r := range rows {
		month := &out[position[r.Month.Time.Format("2006-01")]]
		group := map[string]*figures{"kos": &month.Kos, "kontrakan": &month.Kontrakan, "umum": &month.General}[r.Segment]
		*group = figures{Billed: r.Billed, Income: r.Income, Remaining: r.Remaining, Expenses: r.Expenses}
	}
	return out, nil
}

func (s *Server) unitReport(ctx context.Context, f reportFilter) ([]unitReportJSON, error) {
	first, last := f.days()
	rows, err := s.queries.ReportByUnit(ctx, db.ReportByUnitParams{FirstDay: first, LastDay: last, PropertyType: f.kind, PropertyID: f.propertyID})
	if err != nil {
		return nil, err
	}
	out := make([]unitReportJSON, len(rows))
	for i, r := range rows {
		out[i] = unitReportJSON{
			ID: r.ID, Name: r.Name, Category: r.Category, PropertyName: r.PropertyName, PropertyType: r.PropertyType,
			Billed: r.Billed, Income: r.Income, Remaining: r.Remaining,
		}
	}
	return out, nil
}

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
	months, err := s.monthlyReport(ctx, reportFilter{first: thisMonth().AddDate(0, -5, 0), last: today()})
	if err != nil {
		s.internalError(c, "ambil laporan bulanan", err)
		return
	}
	respondData(c, http.StatusOK, gin.H{
		"units": sum.Units, "occupied": sum.Occupied, "maintenance": sum.Maintenance,
		"overdue_count": sum.OverdueCount, "overdue_amount": sum.OverdueAmount,
		"pending_payments": sum.PendingPayments, "new_inquiries": sum.NewInquiries, "new_complaints": sum.NewComplaints,
		"months": months,
	})
}

// readReportFilter membaca from, to, type, dan property_id. Laporan bulanan,
// tahunan, dan periode bebas hanya berbeda di tanggal yang dikirim.
func readReportFilter(c *gin.Context) (reportFilter, bool) {
	f := checker{}
	day := func(field string) time.Time {
		t, err := time.Parse(time.DateOnly, c.Query(field))
		f.require(err == nil && t.Year() >= 2000 && t.Year() <= 2100, field, "Pilih tanggal.")
		return t
	}
	out := reportFilter{first: day("from"), last: day("to"), kind: f.optionalType(c.Query("type"))}
	if len(f) == 0 {
		f.require(!out.last.Before(out.first), "to", "Tanggal akhir tidak boleh sebelum tanggal awal.")
		f.require(out.last.Before(out.first.AddDate(0, maxReportMonths, 0)), "to", "Paling lama lima tahun sekaligus.")
	}
	if raw := c.Query("property_id"); raw != "" {
		id, err := strconv.ParseInt(raw, 10, 64)
		f.require(err == nil && id > 0, "property_id", "Properti tidak dikenal.")
		out.propertyID = pgtype.Int8{Int64: id, Valid: true}
	}
	return out, !f.failed(c)
}

func (s *Server) report(c *gin.Context) {
	filter, ok := readReportFilter(c)
	if !ok {
		return
	}
	ctx := c.Request.Context()
	if err := s.generateInvoices(ctx); err != nil {
		s.internalError(c, "buat tagihan", err)
		return
	}
	months, err := s.monthlyReport(ctx, filter)
	if err != nil {
		s.internalError(c, "ambil laporan bulanan", err)
		return
	}
	units, err := s.unitReport(ctx, filter)
	if err != nil {
		s.internalError(c, "ambil laporan unit", err)
		return
	}
	respondData(c, http.StatusOK, gin.H{"months": months, "units": units})
}

func (s *Server) exportReport(c *gin.Context) {
	filter, ok := readReportFilter(c)
	if !ok {
		return
	}
	ctx := c.Request.Context()
	if err := s.generateInvoices(ctx); err != nil {
		s.internalError(c, "buat tagihan", err)
		return
	}
	data, err := s.collectReport(ctx, filter)
	if err != nil {
		s.internalError(c, "ambil data laporan", err)
		return
	}
	data.split = c.Query("split") == "1"
	file, err := data.workbook()
	if err != nil {
		s.internalError(c, "buat file laporan", err)
		return
	}
	scope := "semua"
	if filter.kind.Valid {
		scope = string(filter.kind.PropertyType)
	}
	name := fmt.Sprintf("laporan-%s-%s-sampai-%s.xlsx", scope, filter.first.Format(time.DateOnly), filter.last.Format(time.DateOnly))
	c.Header("Content-Disposition", `attachment; filename="`+name+`"`)
	c.Data(http.StatusOK, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", file)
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
