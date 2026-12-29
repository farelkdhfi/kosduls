// Command seed mengisi database development dengan data contoh.
//
//	go run ./cmd/seed
package main

import (
	"context"
	_ "embed"
	"errors"
	"fmt"
	"os"

	"github.com/jackc/pgx/v5"
	"github.com/joho/godotenv"

	"kosduls/backend/internal/config"
	"kosduls/backend/internal/database"
)

//go:embed seed.sql
var seedSQL string

func main() {
	if err := run(context.Background()); err != nil {
		fmt.Fprintln(os.Stderr, "gagal:", err)
		os.Exit(1)
	}
	fmt.Println("data contoh sudah masuk")
}

func run(ctx context.Context) error {
	_ = godotenv.Load()
	cfg, err := config.Load()
	if err != nil {
		return err
	}
	if cfg.IsProduction() {
		return errors.New("data contoh tidak boleh masuk ke production")
	}
	pool, err := database.Connect(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer pool.Close()

	// Satu transaksi: semua masuk, atau tidak ada yang masuk.
	return pgx.BeginFunc(ctx, pool, func(tx pgx.Tx) error {
		var filled bool
		if err := tx.QueryRow(ctx, "SELECT EXISTS (SELECT 1 FROM properties)").Scan(&filled); err != nil {
			return err
		}
		if filled {
			return errors.New("database sudah berisi properti, jadi data contoh tidak ditambahkan")
		}
		// Mode sederhana dipakai karena seed.sql berisi beberapa perintah sekaligus.
		_, err := tx.Exec(ctx, seedSQL, pgx.QueryExecModeSimpleProtocol)
		return err
	})
}
