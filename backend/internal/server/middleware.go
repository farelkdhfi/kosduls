package server

import (
	"crypto/rand"
	"log/slog"
	"net/http"
	"runtime/debug"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
)

const maxBodyBytes = 1 << 20 // 1 MB

// requestLog memberi ID ke setiap permintaan dan mencatat hasilnya. Query string
// sengaja tidak dicatat karena bisa berisi data pribadi.
func requestLog(log *slog.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		start := time.Now()
		id := rand.Text()
		c.Set("request_id", id)
		c.Header("X-Request-ID", id)

		c.Next()

		// Hosting memeriksa /health beberapa kali semenit. Kalau dicatat semua, log
		// yang penting sulit dicari.
		if c.FullPath() == "/api/v1/health" && c.Writer.Status() == http.StatusOK {
			return
		}
		level := slog.LevelInfo
		if c.Writer.Status() >= http.StatusInternalServerError {
			level = slog.LevelError
		}
		log.LogAttrs(c.Request.Context(), level, "request",
			slog.String("request_id", id),
			slog.String("method", c.Request.Method),
			slog.String("path", c.Request.URL.Path),
			slog.Int("status", c.Writer.Status()),
			slog.Duration("duration", time.Since(start)),
		)
	}
}

func recovery(log *slog.Logger) gin.HandlerFunc {
	return gin.CustomRecoveryWithWriter(nil, func(c *gin.Context, err any) {
		log.Error("panic", "request_id", c.GetString("request_id"), "error", err, "stack", string(debug.Stack()))
		respondError(c, http.StatusInternalServerError, "internal_error", "Terjadi kesalahan di server. Coba lagi sebentar.")
	})
}

func secureDefaults() gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Header("X-Content-Type-Options", "nosniff")
		c.Header("Cache-Control", "no-store")
		limit := int64(maxBodyBytes)
		if takesImage(c.Request.Method, c.FullPath()) {
			limit = maxPhotoBytes + 64<<10 // sedikit ruang untuk pembungkus multipart
		}
		c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, limit)
		c.Next()
	}
}

func takesImage(method, path string) bool {
	switch method {
	case http.MethodPost:
		return strings.HasSuffix(path, "/photos") || path == proofUploadPath || path == complaintUploadPath
	case http.MethodPut:
		return strings.HasSuffix(path, "/photos/:id") || strings.HasSuffix(path, "/site-images/:slot")
	}
	return false
}
