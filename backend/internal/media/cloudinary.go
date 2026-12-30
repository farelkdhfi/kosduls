// Package media menyimpan foto di Cloudinary.
package media

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha1"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"maps"
	"mime/multipart"
	"net/http"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"time"
)

// ErrBadImage berarti Cloudinary menolak isi filenya, bukan karena gangguan.
var ErrBadImage = errors.New("file bukan gambar yang bisa dibaca")

type Cloudinary struct {
	cloudName, apiKey, apiSecret string
	apiBase                      string // diganti saat tes
	http                         *http.Client
	now                          func() time.Time
}

func NewCloudinary(cloudName, apiKey, apiSecret string) *Cloudinary {
	return &Cloudinary{
		cloudName: cloudName, apiKey: apiKey, apiSecret: apiSecret,
		apiBase: "https://api.cloudinary.com",
		http:    &http.Client{Timeout: 60 * time.Second},
		now:     time.Now,
	}
}

// Upload mengirim gambar dan mengembalikan ID-nya. Nama file asli tidak dipakai
// sama sekali, jadi tidak ada data pribadi yang ikut masuk ke alamat foto.
func (c *Cloudinary) Upload(ctx context.Context, image []byte) (string, error) {
	return c.upload(ctx, "kosduls/", image, map[string]string{
		"allowed_formats": "jpg,png,webp",
		// Foto dari HP sering 4000 piksel lebih. Yang disimpan cukup sebesar ini.
		"transformation": "c_limit,h_2000,w_2000",
	})
}

// UploadPrivate menyimpan gambar bertipe "authenticated". Gambar ini tidak punya
// alamat publik, jadi hanya bisa dibuka lewat FetchPrivate. Formatnya disamakan
// menjadi JPG supaya mengunduhnya tidak perlu menebak.
func (c *Cloudinary) UploadPrivate(ctx context.Context, image []byte) (string, error) {
	return c.upload(ctx, "kosduls-privat/", image, map[string]string{
		"type":            "authenticated",
		"format":          "jpg",
		"allowed_formats": "jpg,png,webp",
		"transformation":  "c_limit,h_2000,w_2000",
	})
}

// FetchPrivate mengunduh gambar privat. Tautan bertanda tangan yang dipakai hanya
// berlaku satu menit dan tidak pernah sampai ke browser.
func (c *Cloudinary) FetchPrivate(ctx context.Context, publicID string) ([]byte, error) {
	now := c.now()
	params := map[string]string{
		"public_id": publicID, "type": "authenticated", "format": "jpg",
		"timestamp":  strconv.FormatInt(now.Unix(), 10),
		"expires_at": strconv.FormatInt(now.Add(time.Minute).Unix(), 10),
	}
	query := url.Values{"api_key": {c.apiKey}, "signature": {sign(params, c.apiSecret)}}
	for key, value := range params {
		query.Set(key, value)
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, c.apiBase+"/v1_1/"+url.PathEscape(c.cloudName)+"/image/download?"+query.Encode(), nil)
	if err != nil {
		return nil, err
	}
	res, err := c.http.Do(req)
	if err != nil {
		// Error bawaan memuat alamat lengkap beserta tanda tangannya.
		return nil, errors.New("cloudinary download: tidak bisa terhubung")
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("cloudinary download: status %d: %s", res.StatusCode, res.Header.Get("X-Cld-Error"))
	}
	return io.ReadAll(io.LimitReader(res.Body, 20<<20))
}

func (c *Cloudinary) DeletePrivate(ctx context.Context, publicID string) error {
	return c.destroy(ctx, map[string]string{"public_id": publicID, "type": "authenticated", "invalidate": "true"})
}

func (c *Cloudinary) upload(ctx context.Context, folder string, image []byte, params map[string]string) (string, error) {
	params["public_id"] = folder + strings.ToLower(rand.Text())
	var out struct {
		PublicID string `json:"public_id"`
	}
	if err := c.call(ctx, "upload", params, image, &out); err != nil {
		return "", err
	}
	return out.PublicID, nil
}

// Delete menghapus gambar, termasuk salinannya di CDN. Gambar yang memang sudah
// tidak ada tidak dianggap gagal.
func (c *Cloudinary) Delete(ctx context.Context, publicID string) error {
	return c.destroy(ctx, map[string]string{"public_id": publicID, "invalidate": "true"})
}

func (c *Cloudinary) destroy(ctx context.Context, params map[string]string) error {
	var out struct {
		Result string `json:"result"`
	}
	if err := c.call(ctx, "destroy", params, nil, &out); err != nil {
		return err
	}
	if out.Result != "ok" && out.Result != "not found" {
		return fmt.Errorf("cloudinary destroy: %s", out.Result)
	}
	return nil
}

// CardURL dipakai di kartu dan daftar, PhotoURL di galeri. f_auto dan q_auto
// membuat Cloudinary memilih format dan kualitas terkecil untuk tiap browser.
func (c *Cloudinary) CardURL(publicID string) string {
	return c.deliver(publicID, "c_fill,g_auto,ar_4:3,w_800/f_auto,q_auto")
}

func (c *Cloudinary) PhotoURL(publicID string) string {
	return c.deliver(publicID, "c_limit,w_1600/f_auto,q_auto")
}

// FillURL selalu menghasilkan rasio yang diminta, walau file aslinya berbeda.
func (c *Cloudinary) FillURL(publicID, ratio string, width int) string {
	return c.deliver(publicID, fmt.Sprintf("c_fill,g_auto,ar_%s,w_%d/f_auto,q_auto", ratio, width))
}

func (c *Cloudinary) deliver(publicID, transformation string) string {
	return "https://res.cloudinary.com/" + url.PathEscape(c.cloudName) + "/image/upload/" + transformation + "/" + publicID
}

func (c *Cloudinary) call(ctx context.Context, action string, params map[string]string, file []byte, out any) error {
	params["timestamp"] = strconv.FormatInt(c.now().Unix(), 10)

	var body bytes.Buffer
	form := multipart.NewWriter(&body)
	for _, key := range slices.Sorted(maps.Keys(params)) {
		_ = form.WriteField(key, params[key]) // menulis ke memori tidak pernah gagal
	}
	_ = form.WriteField("api_key", c.apiKey)
	_ = form.WriteField("signature", sign(params, c.apiSecret))
	if file != nil {
		part, _ := form.CreateFormFile("file", "foto")
		_, _ = part.Write(file)
	}
	_ = form.Close()

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.apiBase+"/v1_1/"+url.PathEscape(c.cloudName)+"/image/"+action, &body)
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", form.FormDataContentType())
	res, err := c.http.Do(req)
	if err != nil {
		return fmt.Errorf("cloudinary %s: %w", action, err)
	}
	defer res.Body.Close()
	answer, err := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	if err != nil {
		return fmt.Errorf("cloudinary %s: %w", action, err)
	}
	if res.StatusCode != http.StatusOK {
		var failure struct {
			Error struct {
				Message string `json:"message"`
			} `json:"error"`
		}
		_ = json.Unmarshal(answer, &failure)
		err := fmt.Errorf("cloudinary %s: status %d: %s", action, res.StatusCode, failure.Error.Message)
		if action == "upload" && res.StatusCode == http.StatusBadRequest {
			return errors.Join(ErrBadImage, err)
		}
		return err
	}
	return json.Unmarshal(answer, out)
}

// sign mengikuti aturan Cloudinary: parameter diurutkan, digabung, ditambah
// API secret, lalu di-hash. Secret-nya sendiri tidak pernah dikirim.
func sign(params map[string]string, secret string) string {
	pairs := make([]string, 0, len(params))
	for _, key := range slices.Sorted(maps.Keys(params)) {
		pairs = append(pairs, key+"="+params[key])
	}
	sum := sha1.Sum([]byte(strings.Join(pairs, "&") + secret))
	return hex.EncodeToString(sum[:])
}
