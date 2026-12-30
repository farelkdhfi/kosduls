package server

import (
	"bytes"
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/go-pdf/fpdf"

	"kosduls/backend/internal/db"
)

var monthNames = [...]string{"Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"}

func longDate(t time.Time) string {
	return fmt.Sprintf("%d %s %d", t.Day(), monthNames[t.Month()-1], t.Year())
}

// invoiceTitle menamai tagihan. Tagihan sewa bulanan tidak punya keterangan.
func invoiceTitle(description string, period time.Time) string {
	if description != "" {
		return description
	}
	return fmt.Sprintf("Sewa %s %d", monthNames[period.Month()-1], period.Year())
}

func rupiah(amount int64) string {
	digits := strconv.FormatInt(amount, 10)
	for i := len(digits) - 3; i > 0; i -= 3 {
		digits = digits[:i] + "." + digits[i:]
	}
	return "Rp" + digits
}

// receiptPDF menyusun kwitansi satu halaman ukuran A5 mendatar.
func receiptPDF(p db.GetPaymentRow) ([]byte, error) {
	doc := fpdf.New("L", "mm", "A5", "")
	doc.SetTitle("Kwitansi "+p.ReceiptNumber.String, true)
	doc.SetMargins(16, 14, 16)
	doc.SetAutoPageBreak(false, 0)
	doc.AddPage()
	text := doc.UnicodeTranslatorFromDescriptor("") // huruf beraksen seperti é tetap terbaca
	width, height := doc.GetPageSize()

	doc.SetFont("Helvetica", "B", 20)
	doc.Cell(0, 10, "Kwitansi")
	doc.SetFont("Helvetica", "", 10)
	doc.SetXY(16, 14)
	doc.CellFormat(0, 10, p.ReceiptNumber.String, "", 1, "R", false, 0, "")
	doc.CellFormat(0, 5, text(p.PropertyName), "", 1, "L", false, 0, "")
	doc.SetDrawColor(22, 24, 29)
	doc.Line(16, 33, width-16, 33)
	doc.SetY(38)

	remaining := "Lunas"
	if p.RemainingAfter > 0 {
		remaining = rupiah(p.RemainingAfter)
	}
	method := map[db.PaymentMethod]string{db.PaymentMethodTransfer: "Transfer", db.PaymentMethodTunai: "Tunai"}[p.Method]
	for _, row := range [][2]string{
		{"Sudah diterima dari", p.TenantName},
		{"Untuk", invoiceTitle(p.Description, p.Period.Time) + ", " + p.UnitName + ", " + p.PropertyName},
		{"Tanggal bayar", longDate(p.PaidOn.Time)},
		{"Cara bayar", method},
		{"Terbilang", inWords(p.Amount) + " rupiah"},
		{"Sisa tagihan", remaining},
		{"Catatan", p.Note},
	} {
		if row[1] == "" {
			continue
		}
		doc.SetTextColor(91, 97, 107)
		doc.CellFormat(42, 7, row[0], "", 0, "L", false, 0, "")
		doc.SetTextColor(22, 24, 29)
		doc.MultiCell(0, 7, text(row[1]), "", "L", false)
	}

	doc.SetFillColor(230, 242, 251)
	doc.Rect(16, height-44, 72, 16, "F")
	doc.SetXY(16, height-44)
	doc.SetFont("Helvetica", "B", 18)
	doc.CellFormat(72, 16, rupiah(p.Amount), "", 0, "C", false, 0, "")

	doc.SetFont("Helvetica", "", 10)
	doc.SetXY(width-86, height-46)
	doc.CellFormat(70, 5, "Diterima oleh", "", 2, "R", false, 0, "")
	doc.SetFont("Helvetica", "B", 12)
	doc.CellFormat(70, 8, text(p.ReviewerName), "", 2, "R", false, 0, "")
	doc.SetFont("Helvetica", "", 10)
	doc.CellFormat(70, 5, longDate(p.ReviewedAt.Time.In(wib)), "", 0, "R", false, 0, "")

	doc.SetTextColor(91, 97, 107)
	doc.SetFont("Helvetica", "", 8)
	doc.SetXY(16, height-18)
	doc.Cell(0, 5, "Dibuat otomatis oleh Kosduls setelah pembayaran diperiksa pemilik.")

	var out bytes.Buffer
	err := doc.Output(&out)
	return out.Bytes(), err
}

// inWords menulis angka dengan kata: 1250000 menjadi "satu juta dua ratus lima
// puluh ribu".
func inWords(n int64) string {
	small := [...]string{"nol", "satu", "dua", "tiga", "empat", "lima", "enam", "tujuh", "delapan", "sembilan", "sepuluh", "sebelas"}
	rest := func(n int64) string {
		if n == 0 {
			return ""
		}
		return " " + inWords(n)
	}
	switch {
	case n < 12:
		return small[n]
	case n < 20:
		return small[n-10] + " belas"
	case n < 100:
		return small[n/10] + " puluh" + rest(n%10)
	case n < 200:
		return "seratus" + rest(n-100)
	case n < 1000:
		return small[n/100] + " ratus" + rest(n%100)
	case n < 2000:
		return "seribu" + rest(n-1000)
	}
	for _, unit := range []struct {
		size int64
		name string
	}{{1_000_000_000, "miliar"}, {1_000_000, "juta"}, {1000, "ribu"}} {
		if n >= unit.size {
			return strings.TrimSpace(inWords(n/unit.size) + " " + unit.name + rest(n%unit.size))
		}
	}
	return ""
}
