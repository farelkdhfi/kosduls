package auth

import (
	"bytes"
	"strings"
	"testing"
)

func TestPassword(t *testing.T) {
	hash := HashPassword("kamar kosong 12")
	if !CheckPassword("kamar kosong 12", hash) {
		t.Error("password benar ditolak")
	}
	if CheckPassword("Kamar kosong 12", hash) {
		t.Error("password salah diterima")
	}
	if hash == HashPassword("kamar kosong 12") {
		t.Error("salt tidak acak")
	}
	for _, broken := range []string{"", "!", "kamar kosong 12", prefix, prefix + "$", hash[:len(hash)-5]} {
		if CheckPassword("kamar kosong 12", broken) || CheckPassword("", broken) {
			t.Errorf("hash rusak diterima: %q", broken)
		}
	}
	if CheckNobody("password yang tidak pernah dipakai") {
		t.Error("CheckNobody harus selalu gagal")
	}
}

func TestPasswordProblem(t *testing.T) {
	for password, wantOK := range map[string]bool{
		"sembilan9": false, "sepuluh 10": true, strings.Repeat("é", 128): true, strings.Repeat("a", 129): false,
	} {
		if got := PasswordProblem(password) == ""; got != wantOK {
			t.Errorf("%d karakter: boleh = %v, seharusnya %v", len([]rune(password)), got, wantOK)
		}
	}
}

func TestToken(t *testing.T) {
	a, hashA := NewToken()
	b, _ := NewToken()
	if a == b || len(a) != 43 || !bytes.Equal(hashA, HashToken(a)) {
		t.Fatalf("token tidak sesuai: %q %q", a, b)
	}
}
