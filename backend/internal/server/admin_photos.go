package server

import (
	"context"
	"errors"
	"io"
	"net/http"
	"slices"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"kosduls/backend/internal/db"
	"kosduls/backend/internal/media"
)

const (
	maxPhotoBytes  = 10 << 20 // 10 MB
	maxPhotosEach  = 10
	uploadDeadline = 2 * time.Minute
)

// PhotoStore berupa interface supaya handler bisa dites tanpa Cloudinary.
type PhotoStore interface {
	Upload(ctx context.Context, image []byte) (publicID string, err error)
	Delete(ctx context.Context, publicID string) error
	CardURL(publicID string) string
	PhotoURL(publicID string) string
	// FillURL memotong gambar ke rasio tetap, misalnya "4:5".
	FillURL(publicID, ratio string, width int) string

	// Untuk bukti bayar, yang tidak boleh punya alamat publik.
	UploadPrivate(ctx context.Context, image []byte) (publicID string, err error)
	FetchPrivate(ctx context.Context, publicID string) ([]byte, error)
	DeletePrivate(ctx context.Context, publicID string) error
}

func (s *Server) uploadPropertyPhoto(c *gin.Context) {
	s.uploadPhoto(c, "property", s.queries.CountPropertyPhotos, func(id int64) db.AddPhotoParams {
		return db.AddPhotoParams{PropertyID: pgtype.Int8{Int64: id, Valid: true}}
	})
}

func (s *Server) uploadUnitPhoto(c *gin.Context) {
	s.uploadPhoto(c, "unit", s.queries.CountUnitPhotos, func(id int64) db.AddPhotoParams {
		return db.AddPhotoParams{UnitID: pgtype.Int8{Int64: id, Valid: true}}
	})
}

func (s *Server) uploadPhoto(c *gin.Context, entity string, count func(context.Context, int64) (int64, error), row func(int64) db.AddPhotoParams) {
	id, ok := pathID(c)
	if !ok {
		return
	}
	if !s.photosReady(c) {
		return
	}
	ctx := c.Request.Context()
	n, err := count(ctx, id)
	switch {
	case errors.Is(err, pgx.ErrNoRows) && entity == "property":
		respondPropertyNotFound(c)
		return
	case errors.Is(err, pgx.ErrNoRows):
		respondUnitNotFound(c)
		return
	case err != nil:
		s.internalError(c, "hitung foto", err)
		return
	case n >= maxPhotosEach:
		respondInvalid(c, map[string]string{"photo": "Sudah ada 10 foto. Hapus satu dulu sebelum menambah."})
		return
	}

	publicID, ok := s.storePhoto(c)
	if !ok {
		return
	}
	params := row(id)
	params.PublicID = publicID
	photoID, err := s.queries.AddPhoto(ctx, params)
	if err != nil {
		// Tanpa ini, file tertinggal di Cloudinary tanpa ada yang memakainya.
		s.removeFile(c, publicID)
		s.internalError(c, "simpan foto", err)
		return
	}
	s.logActivity(c, "add_photo", entity, id, "")
	respondData(c, http.StatusCreated, adminPhotoJSON{ID: photoID, URL: s.photos.PhotoURL(publicID)})
}

// replacePhoto mengganti gambar tanpa mengubah urutannya.
func (s *Server) replacePhoto(c *gin.Context) {
	id, ok := pathID(c)
	if !ok || !s.photosReady(c) {
		return
	}
	ctx := c.Request.Context()
	// Diperiksa sebelum mengunggah, supaya tidak ada file yang sia-sia.
	exists, err := s.queries.PhotoExists(ctx, id)
	if err != nil {
		s.internalError(c, "cari foto", err)
		return
	}
	if !exists {
		respondPhotoNotFound(c)
		return
	}
	publicID, ok := s.storePhoto(c)
	if !ok {
		return
	}
	old, err := s.queries.ReplacePhoto(ctx, db.ReplacePhotoParams{ID: id, PublicID: publicID})
	if err != nil {
		s.removeFile(c, publicID)
		if errors.Is(err, pgx.ErrNoRows) {
			respondPhotoNotFound(c)
			return
		}
		s.internalError(c, "ganti foto", err)
		return
	}
	s.removeFile(c, old)
	s.logActivity(c, "update", "photo", id, "")
	respondData(c, http.StatusOK, adminPhotoJSON{ID: id, URL: s.photos.PhotoURL(publicID)})
}

func (s *Server) photosReady(c *gin.Context) bool {
	if s.photos == nil {
		respondError(c, http.StatusServiceUnavailable, "photos_unavailable", "Penyimpanan foto belum diatur di server.")
		return false
	}
	return true
}

// storePhoto membaca kolom "photo" dan menyimpannya sebagai gambar publik.
func (s *Server) storePhoto(c *gin.Context) (string, bool) {
	image, ok := s.readImage(c, "photo")
	if !ok {
		return "", false
	}
	publicID, err := s.photos.Upload(c.Request.Context(), image)
	if s.uploadFailed(c, "photo", err) {
		return "", false
	}
	return publicID, true
}

func respondPhotoNotFound(c *gin.Context) {
	respondError(c, http.StatusNotFound, "photo_not_found", "Foto ini sudah tidak ada.")
}

func (s *Server) uploadFailed(c *gin.Context, field string, err error) bool {
	switch {
	case err == nil:
		return false
	case errors.Is(err, media.ErrBadImage):
		s.log.Warn("gambar ditolak", "request_id", c.GetString("request_id"), "error", err)
		respondInvalid(c, map[string]string{field: "Gambar ini tidak bisa dibaca. Coba foto lain."})
	default:
		s.log.Error("unggah gambar", "request_id", c.GetString("request_id"), "error", err)
		respondError(c, http.StatusBadGateway, "upload_failed", "Foto belum berhasil disimpan. Coba lagi sebentar.")
	}
	return true
}

// allowSlowUpload memperpanjang batas waktu, karena unggahan lewat sinyal HP bisa
// lebih lama dari batas server biasa.
func allowSlowUpload(c *gin.Context) {
	rc := http.NewResponseController(c.Writer)
	_ = rc.SetReadDeadline(time.Now().Add(uploadDeadline))
	_ = rc.SetWriteDeadline(time.Now().Add(uploadDeadline + time.Minute))
}

// readImage membaca file dari satu kolom formulir. Jenisnya ditentukan dari isi file,
// karena nama dan Content-Type bisa diisi sembarangan oleh pengirim.
func (s *Server) readImage(c *gin.Context, field string) ([]byte, bool) {
	allowSlowUpload(c)
	file, _, err := c.Request.FormFile(field)
	if tooLarge := (*http.MaxBytesError)(nil); errors.As(err, &tooLarge) {
		respondError(c, http.StatusRequestEntityTooLarge, "body_too_large", "Ukuran foto paling besar 10 MB.")
		return nil, false
	}
	if err != nil {
		respondInvalid(c, map[string]string{field: "Pilih satu foto."})
		return nil, false
	}
	defer file.Close()
	image, err := io.ReadAll(file)
	if err != nil {
		respondError(c, http.StatusBadRequest, "invalid_upload", "Foto tidak terkirim lengkap. Coba lagi.")
		return nil, false
	}
	if len(image) > maxPhotoBytes {
		respondError(c, http.StatusRequestEntityTooLarge, "body_too_large", "Ukuran foto paling besar 10 MB.")
		return nil, false
	}
	if !slices.Contains([]string{"image/jpeg", "image/png", "image/webp"}, http.DetectContentType(image)) {
		respondInvalid(c, map[string]string{field: "Pakai foto berformat JPG, PNG, atau WebP."})
		return nil, false
	}
	return image, true
}

func (s *Server) setCoverPhoto(c *gin.Context) {
	id, ok := pathID(c)
	if !ok {
		return
	}
	n, err := s.queries.SetCoverPhoto(c.Request.Context(), id)
	if err != nil {
		s.internalError(c, "ganti foto sampul", err)
		return
	}
	if n == 0 {
		respondPhotoNotFound(c)
		return
	}
	c.Status(http.StatusNoContent)
}

func (s *Server) deletePhoto(c *gin.Context) {
	id, ok := pathID(c)
	if !ok {
		return
	}
	publicID, err := s.queries.DeletePhoto(c.Request.Context(), id)
	if errors.Is(err, pgx.ErrNoRows) {
		respondPhotoNotFound(c)
		return
	}
	if err != nil {
		s.internalError(c, "hapus foto", err)
		return
	}
	s.removeFile(c, publicID)
	s.logActivity(c, "delete", "photo", id, "")
	c.Status(http.StatusNoContent)
}

// removeFile menghapus file setelah datanya hilang dari database. Kalau gagal,
// yang tersisa hanya file yang tidak terpakai, bukan foto rusak di website.
func (s *Server) removeFile(c *gin.Context, publicID string) {
	if s.photos == nil {
		return
	}
	ctx, cancel := context.WithTimeout(context.WithoutCancel(c.Request.Context()), 15*time.Second)
	defer cancel()
	if err := s.photos.Delete(ctx, publicID); err != nil {
		s.log.Warn("file foto tertinggal", "public_id", publicID, "error", err)
	}
}

func (s *Server) photoURL(publicID string) string {
	if s.photos == nil {
		return ""
	}
	return s.photos.PhotoURL(publicID)
}

func (s *Server) cardURL(publicID string) *string {
	if s.photos == nil || publicID == "" {
		return nil
	}
	url := s.photos.CardURL(publicID)
	return &url
}
