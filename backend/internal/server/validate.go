package server

import (
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgconn"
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
	case strings.ContainsRune(value, 0):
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
