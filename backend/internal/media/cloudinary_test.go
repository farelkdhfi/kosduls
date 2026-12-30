package media

import (
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

// Contoh ini berasal dari dokumentasi Cloudinary.
func TestSign(t *testing.T) {
	got := sign(map[string]string{
		"timestamp": "1315060510", "public_id": "sample_image", "eager": "w_400,h_300,c_pad|w_260,h_200,c_crop",
	}, "abcd")
	if want := "bfd09f95f331f558cbd1320e67aa8d488770583e"; got != want {
		t.Fatalf("tanda tangan = %s, seharusnya %s", got, want)
	}
}

func fake(t *testing.T, handler http.HandlerFunc) *Cloudinary {
	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)
	c := NewCloudinary("demo", "kunci", "rahasia")
	c.apiBase = server.URL
	c.now = func() time.Time { return time.Unix(1700000000, 0) }
	return c
}

func TestUpload(t *testing.T) {
	c := fake(t, func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v1_1/demo/image/upload" {
			t.Errorf("alamat salah: %s", r.URL.Path)
		}
		params := map[string]string{}
		for _, key := range []string{"public_id", "allowed_formats", "transformation", "timestamp"} {
			params[key] = r.FormValue(key)
		}
		if r.FormValue("signature") != sign(params, "rahasia") || r.FormValue("api_key") != "kunci" {
			t.Error("tanda tangan tidak cocok dengan parameter yang dikirim")
		}
		if strings.Contains(r.MultipartForm.Value["signature"][0], "rahasia") || r.FormValue("api_secret") != "" {
			t.Error("API secret ikut terkirim")
		}
		file, _, err := r.FormFile("file")
		if err != nil {
			t.Fatal(err)
		}
		if data, _ := io.ReadAll(file); string(data) != "gambar" {
			t.Errorf("isi file = %q", data)
		}
		io.WriteString(w, `{"public_id":"`+r.FormValue("public_id")+`"}`)
	})
	id, err := c.Upload(t.Context(), []byte("gambar"))
	if err != nil || !strings.HasPrefix(id, "kosduls/") {
		t.Fatalf("id = %q, err = %v", id, err)
	}
}

func TestFailures(t *testing.T) {
	answer := func(status int, body string) *Cloudinary {
		return fake(t, func(w http.ResponseWriter, _ *http.Request) {
			w.WriteHeader(status)
			io.WriteString(w, body)
		})
	}
	if _, err := answer(400, `{"error":{"message":"Invalid image file"}}`).Upload(t.Context(), nil); !errors.Is(err, ErrBadImage) {
		t.Errorf("gambar rusak: %v", err)
	}
	if _, err := answer(401, `{"error":{"message":"Invalid Signature"}}`).Upload(t.Context(), nil); err == nil || errors.Is(err, ErrBadImage) {
		t.Errorf("kunci salah harus dianggap gangguan, bukan gambar rusak: %v", err)
	}
	if err := answer(200, `{"result":"not found"}`).Delete(t.Context(), "x"); err != nil {
		t.Errorf("foto yang sudah tidak ada: %v", err)
	}
	if err := answer(200, `{"result":"error"}`).Delete(t.Context(), "x"); err == nil {
		t.Error("gagal menghapus tidak dilaporkan")
	}
}

func TestURLs(t *testing.T) {
	c := NewCloudinary("demo", "", "")
	want := "https://res.cloudinary.com/demo/image/upload/c_limit,w_1600/f_auto,q_auto/kosduls/abc"
	if got := c.PhotoURL("kosduls/abc"); got != want {
		t.Errorf("%s, seharusnya %s", got, want)
	}
	want = "https://res.cloudinary.com/demo/image/upload/c_fill,g_auto,ar_4:5,w_1200/f_auto,q_auto/kosduls/abc"
	if got := c.FillURL("kosduls/abc", "4:5", 1200); got != want {
		t.Errorf("%s, seharusnya %s", got, want)
	}
}

func TestPrivateImages(t *testing.T) {
	c := fake(t, func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/v1_1/demo/image/upload":
			params := map[string]string{}
			for _, key := range []string{"public_id", "type", "format", "allowed_formats", "transformation", "timestamp"} {
				params[key] = r.FormValue(key)
			}
			if params["type"] != "authenticated" || r.FormValue("signature") != sign(params, "rahasia") {
				t.Errorf("unggahan privat salah: %v", params)
			}
			io.WriteString(w, `{"public_id":"`+r.FormValue("public_id")+`"}`)
		case "/v1_1/demo/image/download":
			q := r.URL.Query()
			want := sign(map[string]string{
				"public_id": q.Get("public_id"), "type": "authenticated", "format": "jpg", "timestamp": "1700000000", "expires_at": "1700000060",
			}, "rahasia")
			if q.Get("signature") != want || q.Get("api_key") != "kunci" {
				t.Errorf("tautan unduh salah: %s", r.URL.RawQuery)
			}
			io.WriteString(w, "isi bukti")
		default:
			t.Errorf("alamat tidak dikenal: %s", r.URL.Path)
		}
	})
	id, err := c.UploadPrivate(t.Context(), []byte("x"))
	if err != nil {
		t.Fatal(err)
	}
	if got, err := c.FetchPrivate(t.Context(), id); err != nil || string(got) != "isi bukti" {
		t.Fatalf("isi = %q, err = %v", got, err)
	}

	c.apiBase = "http://127.0.0.1:1"
	if _, err := c.FetchPrivate(t.Context(), id); err == nil || strings.Contains(err.Error(), "signature") {
		t.Errorf("tanda tangan bocor di pesan error: %v", err)
	}
}
