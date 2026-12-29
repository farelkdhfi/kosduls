// Command api menjalankan server HTTP Kosduls.
package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/joho/godotenv"

	"kosduls/backend/internal/config"
	"kosduls/backend/internal/database"
	"kosduls/backend/internal/db"
	"kosduls/backend/internal/media"
	"kosduls/backend/internal/server"
)

func main() {
	log := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	if err := run(log); err != nil {
		log.Error("aplikasi berhenti", "error", err)
		os.Exit(1)
	}
}

func run(log *slog.Logger) error {
	_ = godotenv.Load() // .env hanya ada di komputer sendiri, bukan di Cloud Run

	cfg, err := config.Load()
	if err != nil {
		return err
	}
	if cfg.IsProduction() {
		gin.SetMode(gin.ReleaseMode)
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	pool, err := database.Connect(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer pool.Close()

	// Tetap nil kalau belum diatur. Jangan isi dengan *Cloudinary yang kosong,
	// karena interface yang berisi pointer nil tidak sama dengan nil.
	var photos server.PhotoStore
	if cfg.HasCloudinary() {
		photos = media.NewCloudinary(cfg.CloudinaryCloudName, cfg.CloudinaryAPIKey, cfg.CloudinaryAPISecret)
	} else {
		log.Warn("Cloudinary belum diatur, jadi foto tidak bisa diunggah atau ditampilkan")
	}

	srv := &http.Server{
		Addr:              fmt.Sprintf(":%d", cfg.Port),
		Handler:           server.New(cfg, log, pool, db.New(pool), photos).Handler(),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	failed := make(chan error, 1)
	go func() {
		log.Info("server menyala", "port", cfg.Port, "env", cfg.Env)
		failed <- srv.ListenAndServe()
	}()

	select {
	case err := <-failed:
		if errors.Is(err, http.ErrServerClosed) {
			return nil
		}
		return err
	case <-ctx.Done():
	}

	// Cloud Run memberi waktu sekitar 10 detik sebelum mematikan paksa.
	log.Info("menyelesaikan permintaan yang masih berjalan")
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
	defer cancel()
	return srv.Shutdown(shutdownCtx)
}
