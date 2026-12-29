package server

import (
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"

	"github.com/gin-gonic/gin"
)

// decodeJSON membaca isi permintaan ke dst. Kalau gagal, jawabannya sudah
// dikirim dan hasilnya false.
func decodeJSON(c *gin.Context, dst any) bool {
	if mediaType, _, _ := mime.ParseMediaType(c.GetHeader("Content-Type")); mediaType != "application/json" {
		respondError(c, http.StatusUnsupportedMediaType, "unsupported_media_type", "Kirim data dalam bentuk JSON.")
		return false
	}
	dec := json.NewDecoder(c.Request.Body)
	dec.DisallowUnknownFields()
	err := dec.Decode(dst)
	if err == nil {
		if _, extra := dec.Token(); extra == io.EOF {
			return true
		}
	}
	if tooLarge := (*http.MaxBytesError)(nil); errors.As(err, &tooLarge) {
		respondError(c, http.StatusRequestEntityTooLarge, "body_too_large", "Data yang dikirim terlalu besar.")
		return false
	}
	respondError(c, http.StatusBadRequest, "invalid_json", "Data yang dikirim tidak bisa dibaca.")
	return false
}
