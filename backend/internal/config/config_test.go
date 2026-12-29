package config

import "testing"

func TestLoad(t *testing.T) {
	tests := []struct {
		name           string
		env, port, url string
		wantErr        bool
	}{
		{"nilai bawaan", "", "", "postgres://x", false},
		{"tanpa database", "", "", "", true},
		{"port bukan angka", "", "abc", "postgres://x", true},
		{"port di luar batas", "", "70000", "postgres://x", true},
		{"env tidak dikenal", "staging", "", "postgres://x", true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Setenv("APP_ENV", tt.env)
			t.Setenv("PORT", tt.port)
			t.Setenv("DATABASE_URL", tt.url)
			if _, err := Load(); (err != nil) != tt.wantErr {
				t.Fatalf("err = %v, wantErr = %v", err, tt.wantErr)
			}
		})
	}
}

func TestLoadProductionNeedsSecuritySettings(t *testing.T) {
	const secret = "0123456789abcdef0123456789abcdef"
	tests := []struct {
		name, origin, secret string
		wantErr              bool
	}{
		{"lengkap", "https://kosduls.com", secret, false},
		{"tanpa alamat website", "", secret, true},
		{"alamat tanpa https", "http://kosduls.com", secret, true},
		{"garis miring di akhir", "https://kosduls.com/", secret, true},
		{"rahasia terlalu pendek", "https://kosduls.com", "pendek", true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Setenv("APP_ENV", "production")
			t.Setenv("DATABASE_URL", "postgres://x")
			t.Setenv("PUBLIC_ORIGIN", tt.origin)
			t.Setenv("PROXY_SECRET", tt.secret)
			if _, err := Load(); (err != nil) != tt.wantErr {
				t.Fatalf("err = %v, wantErr = %v", err, tt.wantErr)
			}
		})
	}
}
