// Package database mengurus koneksi PostgreSQL dan migrasi skema.
package database

import (
	"context"
	"embed"
	"fmt"
	"io/fs"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/jackc/pgx/v5/stdlib"
	"github.com/pressly/goose/v3"
)

//go:embed migrations/*.sql
var migrationFiles embed.FS

// Connect membuat kumpulan koneksi. Jumlahnya dibatasi kecil karena versi lama
// dan baru aplikasi sempat berjalan bersamaan saat deploy.
func Connect(ctx context.Context, url string) (*pgxpool.Pool, error) {
	cfg, err := pgxpool.ParseConfig(url)
	if err != nil {
		// Error aslinya tidak diteruskan supaya password tidak masuk log.
		return nil, fmt.Errorf("format DATABASE_URL tidak valid")
	}
	cfg.MaxConns = 5
	cfg.MaxConnIdleTime = 2 * time.Minute
	return pgxpool.NewWithConfig(ctx, cfg)
}

// NewMigrator menyiapkan goose dengan file migrasi yang tertanam di binary.
func NewMigrator(pool *pgxpool.Pool) (*goose.Provider, error) {
	files, err := fs.Sub(migrationFiles, "migrations")
	if err != nil {
		return nil, err
	}
	return goose.NewProvider(goose.DialectPostgres, stdlib.OpenDBFromPool(pool), files)
}
