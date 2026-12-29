// Package config membaca pengaturan aplikasi dari environment variable.
package config

import (
	"errors"
	"fmt"
	"os"
	"strconv"
)

type Config struct {
	Env         string
	Port        int
	DatabaseURL string
}

func (c Config) IsProduction() bool { return c.Env == "production" }

// Load gagal di awal kalau ada pengaturan yang kosong atau salah, supaya
// masalahnya ketahuan saat aplikasi menyala, bukan saat dipakai pengunjung.
func Load() (Config, error) {
	cfg := Config{
		Env:         envOr("APP_ENV", "development"),
		DatabaseURL: os.Getenv("DATABASE_URL"),
	}

	var errs []error
	if cfg.Env != "development" && cfg.Env != "production" {
		errs = append(errs, fmt.Errorf("APP_ENV harus development atau production, bukan %q", cfg.Env))
	}
	port, err := strconv.Atoi(envOr("PORT", "8080"))
	if err != nil || port < 1 || port > 65535 {
		errs = append(errs, errors.New("PORT harus angka 1 sampai 65535"))
	}
	cfg.Port = port
	if cfg.DatabaseURL == "" {
		errs = append(errs, errors.New("DATABASE_URL belum diisi"))
	}
	return cfg, errors.Join(errs...)
}

// MigrationDatabaseURL memakai koneksi langsung kalau ada, karena migrasi
// butuh satu koneksi yang tetap, bukan lewat pooler.
func MigrationDatabaseURL() (string, error) {
	if url := envOr("MIGRATION_DATABASE_URL", os.Getenv("DATABASE_URL")); url != "" {
		return url, nil
	}
	return "", errors.New("MIGRATION_DATABASE_URL atau DATABASE_URL belum diisi")
}

func envOr(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
