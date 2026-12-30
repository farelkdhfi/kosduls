package server

import (
	"errors"
	"fmt"
	"net/http"
	"net/mail"
	"regexp"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"

	"kosduls/backend/internal/db"
)

// checker mengumpulkan kesalahan isian, supaya semuanya dilaporkan sekaligus.
type checker map[string]string

func (f checker) text(field, value string, required bool, longest int) string {
	value = strings.TrimSpace(value)
	switch {
	case required && value == "":
		f[field] = "Wajib diisi."
	case utf8.RuneCountInString(value) > longest:
		f[field] = fmt.Sprintf("Paling panjang %d huruf.", longest)
	case strings.ContainsRune(value, 0) || !utf8.ValidString(value):
		f[field] = "Ada karakter yang tidak bisa disimpan."
	}
	return value
}

func (f checker) require(ok bool, field, message string) {
	if _, exists := f[field]; !ok && !exists {
		f[field] = message
	}
}

// failed mengirim jawaban 422 kalau ada kesalahan.
func (f checker) failed(c *gin.Context) bool {
	if len(f) == 0 {
		return false
	}
	respondInvalid(c, f)
	return true
}

func pathID(c *gin.Context) (int64, bool) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || id < 1 {
		respondError(c, http.StatusNotFound, "not_found", "Data tidak ditemukan.")
		return 0, false
	}
	return id, true
}

// violates memeriksa apakah database menolak perintah karena aturan tertentu.
func violates(err error, constraint string) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.ConstraintName == constraint
}

func isForeignKeyError(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23503"
}

// slugify mengubah nama menjadi potongan alamat: "Kos Melati 2" jadi "kos-melati-2".
func slugify(name string) string {
	var b strings.Builder
	for _, r := range strings.ToLower(name) {
		if r >= 'a' && r <= 'z' || r >= '0' && r <= '9' {
			b.WriteRune(r)
		} else if s := b.String(); s != "" && !strings.HasSuffix(s, "-") {
			b.WriteByte('-')
		}
		if b.Len() >= 60 {
			break
		}
	}
	if s := strings.Trim(b.String(), "-"); s != "" {
		return s
	}
	return "hunian"
}

// parseEmail merapikan email dan memastikan bentuknya lengkap.
func parseEmail(raw string) (string, bool) {
	email := strings.ToLower(strings.TrimSpace(raw))
	addr, err := mail.ParseAddress(email)
	return email, err == nil && addr.Address == email && len(email) <= 254
}

var (
	indonesianPhone = regexp.MustCompile(`^62[2-9]\d{6,12}$`)
	foreignPhone    = regexp.MustCompile(`^[1-9]\d{7,14}$`)
	phoneFiller     = strings.NewReplacer(" ", "", "-", "", ".", "", "(", "", ")", "")
)

// parsePhone menyamakan 0812-3456-7890, +62 812..., dan 62812... menjadi satu
// bentuk: 6281234567890. Bentuk ini langsung bisa dipakai di tautan WhatsApp.
// Nomor luar negeri harus diawali tanda +.
func parsePhone(raw string) (string, bool) {
	digits, plus := strings.CutPrefix(phoneFiller.Replace(strings.TrimSpace(raw)), "+")
	switch {
	case plus && !strings.HasPrefix(digits, "62"):
		return digits, foreignPhone.MatchString(digits)
	case strings.HasPrefix(digits, "0"):
		digits = "62" + digits[1:]
	case strings.HasPrefix(digits, "8"):
		digits = "62" + digits
	}
	return digits, indonesianPhone.MatchString(digits)
}

// optionalType membaca jenis properti yang boleh kosong, untuk saringan daftar.
func (f checker) optionalType(raw string) db.NullPropertyType {
	t := db.PropertyType(raw)
	f.require(raw == "" || t == db.PropertyTypeKos || t == db.PropertyTypeKontrakan, "type", "Pilih kos atau kontrakan.")
	return db.NullPropertyType{PropertyType: t, Valid: raw != ""}
}

func (f checker) amount(field string, value int64) {
	f.require(value >= 1 && value <= maxPrice, field, "Isi jumlah antara Rp1 dan Rp1 miliar.")
}

func (f checker) phone(field, value string) string {
	phone, ok := parsePhone(value)
	f.require(ok, field, "Isi nomor yang lengkap, misalnya 0812 3456 7890.")
	return phone
}

// Kos dan pemiliknya ada di zona WIB, sedangkan server hosting memakai UTC.
// Tanpa ini, "hari ini" salah setiap pukul 00.00 sampai 07.00.
var wib = time.FixedZone("WIB", 7*60*60)

func today() time.Time {
	y, m, d := time.Now().In(wib).Date()
	return time.Date(y, m, d, 0, 0, 0, 0, time.UTC)
}

// date membaca tanggal YYYY-MM-DD yang berada di antara dua batas, keduanya termasuk.
func (f checker) date(field, value string, earliest, latest time.Time, message string) pgtype.Date {
	t, err := time.Parse(time.DateOnly, value)
	f.require(err == nil, field, "Pilih tanggal.")
	f.require(!t.Before(earliest) && !t.After(latest), field, message)
	return pgtype.Date{Time: t, Valid: true}
}
