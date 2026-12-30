package server

import (
	"net/http"
	"time"

	"github.com/gin-gonic/gin"

	"kosduls/backend/internal/db"
)

type occupantJSON struct {
	LeaseID     int64  `json:"lease_id"`
	TenantID    int64  `json:"tenant_id"`
	Name        string `json:"name"`
	Phone       string `json:"phone"`
	MonthlyRent int64  `json:"monthly_rent"`
	DueDay      int16  `json:"due_day"`
	StartDate   string `json:"start_date"`
	// Jatuh tempo berikutnya, atau null untuk penghuni gratis.
	NextDue *string `json:"next_due"`
	Arrears int64   `json:"arrears"`
}

type unitOverviewJSON struct {
	ID           int64           `json:"id"`
	Name         string          `json:"name"`
	Category     string          `json:"category"`
	MonthlyPrice int64           `json:"monthly_price"`
	Status       string          `json:"status"`
	IsPublished  bool            `json:"is_published"`
	PropertyID   int64           `json:"property_id"`
	PropertyName string          `json:"property_name"`
	PropertyType db.PropertyType `json:"property_type"`
	Occupant     *occupantJSON   `json:"occupant"`
}

// occupancy sama dengan status di katalog, ditambah "gratis" untuk unit yang
// ditempati tanpa bayar. Pengunjung tetap melihatnya sebagai terisi.
func occupancy(u db.ListUnitsOverviewRow) string {
	if u.LeaseID.Valid && u.MonthlyRent.Int64 == 0 {
		return "gratis"
	}
	return u.Status
}

// nextDueDate mencari jatuh tempo terdekat mulai hari ini. Tanggal yang tidak ada
// di suatu bulan memakai hari terakhir bulan itu.
func nextDueDate(from time.Time, dueDay int) time.Time {
	for month := from.AddDate(0, 0, 1-from.Day()); ; month = month.AddDate(0, 1, 0) {
		lastDay := month.AddDate(0, 1, -1)
		if due := month.AddDate(0, 0, min(dueDay, lastDay.Day())-1); !due.Before(from) {
			return due
		}
	}
}

func (s *Server) listUnitsOverview(c *gin.Context) {
	ctx := c.Request.Context()
	if err := s.generateInvoices(ctx); err != nil {
		s.internalError(c, "buat tagihan", err)
		return
	}
	rows, err := s.queries.ListUnitsOverview(ctx)
	if err != nil {
		s.internalError(c, "ambil data unit", err)
		return
	}
	out := make([]unitOverviewJSON, len(rows))
	for i, u := range rows {
		out[i] = unitOverviewJSON{
			ID: u.ID, Name: u.Name, Category: u.Category, MonthlyPrice: u.MonthlyPrice, Status: occupancy(u), IsPublished: u.IsPublished,
			PropertyID: u.PropertyID, PropertyName: u.PropertyName, PropertyType: u.PropertyType,
		}
		if !u.LeaseID.Valid {
			continue
		}
		occupant := &occupantJSON{
			LeaseID: u.LeaseID.Int64, TenantID: u.TenantID.Int64, Name: u.TenantName.String, Phone: u.TenantPhone.String,
			MonthlyRent: u.MonthlyRent.Int64, DueDay: u.DueDay.Int16, StartDate: u.StartDate.Time.Format(time.DateOnly), Arrears: u.Arrears,
		}
		if occupant.MonthlyRent > 0 {
			from := today()
			if u.StartDate.Time.After(from) {
				from = u.StartDate.Time
			}
			next := nextDueDate(from, int(occupant.DueDay)).Format(time.DateOnly)
			occupant.NextDue = &next
		}
		out[i].Occupant = occupant
	}
	respondData(c, http.StatusOK, out)
}
