// Package auth berisi hash password dan token sesi.
package auth

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/base64"
	"fmt"
	"strings"
	"unicode/utf8"

	"golang.org/x/crypto/argon2"
)

const (
	MinPasswordLength = 10
	MaxPasswordLength = 128

	// Ukuran Argon2id sesuai anjuran OWASP: 19 MiB memori, 2 putaran.
	memoryKiB  = 19 * 1024
	iterations = 2
	threads    = 1
	saltBytes  = 16
	keyBytes   = 32
)

var prefix = fmt.Sprintf("$argon2id$v=%d$m=%d,t=%d,p=%d$", argon2.Version, memoryKiB, iterations, threads)

// dummyHash dipakai saat email tidak terdaftar, supaya lamanya jawaban tidak
// membocorkan email mana yang punya akun.
var dummyHash = HashPassword("password yang tidak pernah dipakai")

// HashPassword menghasilkan hash dengan salt acak, jadi dua orang dengan
// password sama tetap punya hash yang berbeda.
func HashPassword(password string) string {
	salt := make([]byte, saltBytes)
	rand.Read(salt) // tidak pernah gagal sejak Go 1.24
	key := argon2.IDKey([]byte(password), salt, iterations, memoryKiB, threads, keyBytes)
	enc := base64.RawStdEncoding
	return prefix + enc.EncodeToString(salt) + "$" + enc.EncodeToString(key)
}

func CheckPassword(password, hash string) bool {
	rest, ok := strings.CutPrefix(hash, prefix)
	if !ok {
		return false
	}
	saltText, keyText, _ := strings.Cut(rest, "$")
	salt, err1 := base64.RawStdEncoding.DecodeString(saltText)
	want, err2 := base64.RawStdEncoding.DecodeString(keyText)
	if err1 != nil || err2 != nil || len(want) != keyBytes {
		return false
	}
	got := argon2.IDKey([]byte(password), salt, iterations, memoryKiB, threads, keyBytes)
	return subtle.ConstantTimeCompare(got, want) == 1
}

// CheckNobody menghabiskan waktu yang sama dengan CheckPassword, lalu gagal.
func CheckNobody(password string) bool {
	CheckPassword(password, dummyHash)
	return false
}

// PasswordProblem menjelaskan kenapa password baru ditolak, atau "" kalau boleh.
func PasswordProblem(password string) string {
	switch n := utf8.RuneCountInString(password); {
	case n < MinPasswordLength:
		return fmt.Sprintf("Password minimal %d karakter.", MinPasswordLength)
	case n > MaxPasswordLength:
		return fmt.Sprintf("Password paling panjang %d karakter.", MaxPasswordLength)
	}
	return ""
}

// TemporaryPassword membuat password awal yang gampang disalin, misalnya
// "k3xd-7qzm-h2wt". Penyewa wajib menggantinya saat pertama masuk.
func TemporaryPassword() string {
	t := strings.ToLower(rand.Text())
	return t[:4] + "-" + t[4:8] + "-" + t[8:12]
}
