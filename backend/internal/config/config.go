// Package config membaca pengaturan aplikasi dari environment variable.
package config

import (
	"errors"
	"fmt"
	"net/url"
	"os"
	"strconv"
)

type Config struct {
	Env         string
	Port        int
	DatabaseURL string
	// PublicOrigin adalah alamat website, misalnya https://kosduls.com.
	PublicOrigin string
	// ProxySecret membuktikan bahwa permintaan datang dari worker Cloudflare
	// kita, jadi alamat IP pengunjung yang dibawanya boleh dipercaya.
	ProxySecret string

	CloudinaryCloudName, CloudinaryAPIKey, CloudinaryAPISecret string
}

// HasCloudinary false berarti fitur foto dimatikan, sedangkan yang lain tetap jalan.
func (c Config) HasCloudinary() bool {
	return c.CloudinaryCloudName != "" && c.CloudinaryAPIKey != "" && c.CloudinaryAPISecret != ""
}

func (c Config) IsProduction() bool { return c.Env == "production" }

// Load gagal di awal kalau ada pengaturan yang kosong atau salah, supaya
// masalahnya ketahuan saat aplikasi menyala, bukan saat dipakai pengunjung.
func Load() (Config, error) {
	cfg := Config{
		Env:          envOr("APP_ENV", "development"),
		DatabaseURL:  os.Getenv("DATABASE_URL"),
		PublicOrigin: os.Getenv("PUBLIC_ORIGIN"),
		ProxySecret:  os.Getenv("PROXY_SECRET"),

		CloudinaryCloudName: os.Getenv("CLOUDINARY_CLOUD_NAME"),
		CloudinaryAPIKey:    os.Getenv("CLOUDINARY_API_KEY"),
		CloudinaryAPISecret: os.Getenv("CLOUDINARY_API_SECRET"),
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
	if partly := cfg.CloudinaryCloudName + cfg.CloudinaryAPIKey + cfg.CloudinaryAPISecret; !cfg.HasCloudinary() && (partly != "" || cfg.IsProduction()) {
		errs = append(errs, errors.New("isi CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, dan CLOUDINARY_API_SECRET"))
	}
	if cfg.IsProduction() {
		if u, err := url.Parse(cfg.PublicOrigin); err != nil || u.Scheme != "https" || u.Host == "" || u.Path != "" {
			errs = append(errs, errors.New("PUBLIC_ORIGIN harus alamat website seperti https://kosduls.com, tanpa garis miring di akhir"))
		}
		if len(cfg.ProxySecret) < 32 {
			errs = append(errs, errors.New("PROXY_SECRET minimal 32 karakter"))
		}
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
