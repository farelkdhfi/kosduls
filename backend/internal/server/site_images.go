package server

import (
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5"

	"kosduls/backend/internal/db"
)

// siteImages adalah gambar beranda yang boleh diganti pemilik. Rasionya mengikuti
// tempatnya di halaman, jadi gambar apa pun tidak mengubah tata letak.
var siteImages = map[string]struct {
	ratio string
	width int
}{
	"utama":     {"4:5", 1200},
	"kos":       {"8:5", 1000},
	"kontrakan": {"8:5", 1000},
}

// siteImageURLs selalu memuat semua tempat. Nilainya null kalau belum diganti.
func (s *Server) siteImageURLs(c *gin.Context) (map[string]*string, error) {
	urls := make(map[string]*string, len(siteImages))
	for slot := range siteImages {
		urls[slot] = nil
	}
	if s.photos == nil {
		return urls, nil
	}
	rows, err := s.queries.ListSiteImages(c.Request.Context())
	if err != nil {
		return nil, err
	}
	for _, row := range rows {
		if place, ok := siteImages[row.Slot]; ok {
			url := s.photos.FillURL(row.PublicID, place.ratio, place.width)
			urls[row.Slot] = &url
		}
	}
	return urls, nil
}

func siteImageSlot(c *gin.Context) (string, bool) {
	slot := c.Param("slot")
	if _, ok := siteImages[slot]; !ok {
		respondError(c, http.StatusNotFound, "not_found", "Tempat gambar ini tidak dikenal.")
		return "", false
	}
	return slot, true
}

func (s *Server) saveSiteImage(c *gin.Context) {
	slot, ok := siteImageSlot(c)
	if !ok || !s.photosReady(c) {
		return
	}
	publicID, ok := s.storePhoto(c)
	if !ok {
		return
	}
	old, err := s.queries.SaveSiteImage(c.Request.Context(), db.SaveSiteImageParams{Slot: slot, PublicID: publicID})
	if err != nil {
		s.removeFile(c, publicID)
		s.internalError(c, "simpan gambar beranda", err)
		return
	}
	if old != "" {
		s.removeFile(c, old)
	}
	s.logActivity(c, "update", "site_image", 0, "")
	c.Status(http.StatusNoContent)
}

func (s *Server) deleteSiteImage(c *gin.Context) {
	slot, ok := siteImageSlot(c)
	if !ok {
		return
	}
	old, err := s.queries.DeleteSiteImage(c.Request.Context(), slot)
	if errors.Is(err, pgx.ErrNoRows) {
		c.Status(http.StatusNoContent) // memang sudah memakai ilustrasi
		return
	}
	if err != nil {
		s.internalError(c, "hapus gambar beranda", err)
		return
	}
	s.removeFile(c, old)
	s.logActivity(c, "reset", "site_image", 0, "")
	c.Status(http.StatusNoContent)
}
