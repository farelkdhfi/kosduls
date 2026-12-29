// Command migrate menjalankan migrasi database.
//
//	go run ./cmd/migrate up      jalankan semua migrasi baru
//	go run ./cmd/migrate down    batalkan satu migrasi terakhir
//	go run ./cmd/migrate status  lihat migrasi yang sudah dan belum jalan
package main

import (
	"context"
	"fmt"
	"os"

	"github.com/joho/godotenv"

	"kosduls/backend/internal/config"
	"kosduls/backend/internal/database"
)

func main() {
	if err := run(os.Args[1:]); err != nil {
		fmt.Fprintln(os.Stderr, "gagal:", err)
		os.Exit(1)
	}
}

func run(args []string) error {
	if len(args) != 1 {
		return fmt.Errorf("pakai salah satu: up, down, status")
	}
	_ = godotenv.Load()
	url, err := config.MigrationDatabaseURL()
	if err != nil {
		return err
	}

	ctx := context.Background()
	pool, err := database.Connect(ctx, url)
	if err != nil {
		return err
	}
	defer pool.Close()
	m, err := database.NewMigrator(pool)
	if err != nil {
		return err
	}

	switch args[0] {
	case "up":
		results, err := m.Up(ctx)
		for _, r := range results {
			fmt.Println("selesai:", r.Source.Path)
		}
		if err == nil && len(results) == 0 {
			fmt.Println("tidak ada migrasi baru")
		}
		return err
	case "down":
		r, err := m.Down(ctx)
		if err != nil {
			return err
		}
		fmt.Println("dibatalkan:", r.Source.Path)
		return nil
	case "status":
		statuses, err := m.Status(ctx)
		for _, s := range statuses {
			fmt.Printf("%-8s %s\n", s.State, s.Source.Path)
		}
		return err
	default:
		return fmt.Errorf("perintah %q tidak dikenal, pakai: up, down, status", args[0])
	}
}
