package server

import (
	"errors"
	"net/http"
	"slices"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"kosduls/backend/internal/db"
)

const rowsPerPage = 20

// month membaca bulan berbentuk YYYY-MM. Kosong berarti tidak disaring.
func (f checker) month(field, raw string) pgtype.Date {
	if raw == "" {
		return pgtype.Date{}
	}
	t, err := time.Parse("2006-01", raw)
	f.require(err == nil && t.Year() >= 2000 && t.Year() <= 2100, field, "Pilih bulan.")
	return pgtype.Date{Time: t, Valid: true}
}

func (f checker) page(c *gin.Context) int64 {
	page, err := strconv.ParseInt(c.DefaultQuery("page", "1"), 10, 64)
	f.require(err == nil && page >= 1 && page <= maxPage, "page", "Halaman tidak dikenal.")
	return page
}

func (s *Server) listExpenses(c *gin.Context) {
	f := checker{}
	month, page, segment := f.month("month", c.Query("month")), f.page(c), c.Query("type")
	f.require(slices.Contains([]string{"", "kos", "kontrakan", "umum"}, segment), "type", "Pilih kos, kontrakan, atau umum.")
	if f.failed(c) {
		return
	}
	rows, err := s.queries.ListExpenses(c.Request.Context(), db.ListExpensesParams{
		Month: month, Segment: pgtype.Text{String: segment, Valid: segment != ""}, PageLimit: rowsPerPage, PageOffset: int32((page - 1) * rowsPerPage),
	})
	if err != nil {
		s.internalError(c, "ambil pengeluaran", err)
		return
	}
	var total, totalAmount int64
	out := make([]gin.H, len(rows))
	for i, e := range rows {
		total, totalAmount = e.Total, e.TotalAmount
		out[i] = gin.H{
			"id": e.ID, "property_id": e.PropertyID, "property_name": e.PropertyName, "category": e.Category,
			"description": e.Description, "amount": e.Amount, "spent_on": e.SpentOn.Time.Format(time.DateOnly),
		}
	}
	c.JSON(http.StatusOK, gin.H{
		"data": out,
		"meta": gin.H{"page": page, "per_page": rowsPerPage, "total": total, "total_amount": totalAmount},
	})
}

type expenseInput struct {
	PropertyID  *int64 `json:"property_id"`
	Category    string `json:"category"`
	Description string `json:"description"`
	Amount      int64  `json:"amount"`
	SpentOn     string `json:"spent_on"`
}

func readExpense(c *gin.Context) (db.CreateExpenseParams, bool) {
	var in expenseInput
	if !decodeJSON(c, &in) {
		return db.CreateExpenseParams{}, false
	}
	f := checker{}
	out := db.CreateExpenseParams{
		Category: f.text("category", in.Category, true, 50), Description: f.text("description", in.Description, false, 300), Amount: in.Amount,
		SpentOn: f.date("spent_on", in.SpentOn, today().AddDate(-5, 0, 0), today(), "Pilih tanggal dalam lima tahun terakhir."),
	}
	f.amount("amount", in.Amount)
	if in.PropertyID != nil {
		out.PropertyID = pgtype.Int8{Int64: *in.PropertyID, Valid: true}
	}
	return out, !f.failed(c)
}

func (s *Server) createExpense(c *gin.Context) {
	in, ok := readExpense(c)
	if !ok {
		return
	}
	id, err := s.queries.CreateExpense(c.Request.Context(), in)
	if s.expenseSaveFailed(c, err) {
		return
	}
	s.logActivity(c, "create", "expense", id, in.Category)
	respondData(c, http.StatusCreated, gin.H{"id": id})
}

func (s *Server) updateExpense(c *gin.Context) {
	id, ok := pathID(c)
	if !ok {
		return
	}
	in, ok := readExpense(c)
	if !ok {
		return
	}
	n, err := s.queries.UpdateExpense(c.Request.Context(), db.UpdateExpenseParams{
		ID: id, PropertyID: in.PropertyID, Category: in.Category, Description: in.Description, Amount: in.Amount, SpentOn: in.SpentOn,
	})
	if s.expenseSaveFailed(c, err) {
		return
	}
	if n == 0 {
		respondExpenseNotFound(c)
		return
	}
	s.logActivity(c, "update", "expense", id, in.Category)
	c.Status(http.StatusNoContent)
}

func (s *Server) expenseSaveFailed(c *gin.Context, err error) bool {
	switch {
	case err == nil:
		return false
	case isForeignKeyError(err):
		respondInvalid(c, map[string]string{"property_id": "Properti ini sudah tidak ada."})
	default:
		s.internalError(c, "simpan pengeluaran", err)
	}
	return true
}

func (s *Server) deleteExpense(c *gin.Context) {
	id, ok := pathID(c)
	if !ok {
		return
	}
	category, err := s.queries.DeleteExpense(c.Request.Context(), id)
	if errors.Is(err, pgx.ErrNoRows) {
		respondExpenseNotFound(c)
		return
	}
	if err != nil {
		s.internalError(c, "hapus pengeluaran", err)
		return
	}
	s.logActivity(c, "delete", "expense", id, category)
	c.Status(http.StatusNoContent)
}

func respondExpenseNotFound(c *gin.Context) {
	respondError(c, http.StatusNotFound, "expense_not_found", "Pengeluaran ini tidak ditemukan.")
}
