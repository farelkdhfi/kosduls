package config

import "testing"

func TestLoad(t *testing.T) {
	tests := []struct {
		name           string
		env, port, url string
		wantErr        bool
	}{
		{"nilai bawaan", "", "", "postgres://x", false},
		{"production", "production", "9000", "postgres://x", false},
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
