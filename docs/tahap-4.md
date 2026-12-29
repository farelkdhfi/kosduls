# Panduan commit tahap 4

Pemilik mengelola properti, kamar, dan foto. Jalankan perintah git dari folder utama repo. Commit setelah kode dibaca dan dites.

## 1. Backend (Farel)

**Commit 1.** Baca bagian tahap 4 di `docs/api.md`

```
git add docs README.md
git commit -m "docs: tambah kontrak API kelola properti dan foto"
```

**Commit 2.** Tes dari folder `backend`: `go run ./cmd/migrate up`

```
git add backend/internal/database backend/queries backend/internal/db
git commit -m "feat(backend): tambah query kelola properti, unit, dan foto"
```

**Commit 3.** Tes dari folder `backend`: `go test ./internal/media ./internal/config`

```
git add backend/internal/media backend/internal/config backend/.env.example
git commit -m "feat(backend): tambah penyimpanan foto di Cloudinary"
```

**Commit 4.** Tes dari folder `backend`: `go test ./...`, lalu `go run ./cmd/api`

```
git add backend/internal/server/admin_properties.go backend/internal/server/admin_photos.go backend/internal/server/validate.go backend/internal/server/server.go backend/internal/server/middleware.go backend/internal/server/catalog.go backend/internal/server/auth.go backend/internal/server/server_test.go backend/internal/server/catalog_test.go backend/internal/server/auth_test.go backend/cmd/api
git commit -m "feat(backend): tambah endpoint kelola properti, unit, dan foto"
```

**Commit 5.** Tes dari folder `backend`: `go test ./internal/server`

```
git add backend/internal/server/admin_test.go
git commit -m "test(backend): pastikan semua endpoint admin terkunci"
git push -u origin tahap-4-backend
```

## 2. Frontend (Ardhi)

**Commit 1.** Tes dari folder `frontend`: `npm run typecheck`

```
git add frontend/src/lib
git commit -m "feat(frontend): tambah pengiriman data properti dan pengecil foto"
```

**Commit 2.** Tes: `npm run typecheck`

```
git add frontend/src/components
git commit -m "feat(frontend): tambah pengelola foto, pemilih lokasi, dan galeri"
```

**Commit 3.** Tes: `npm run typecheck`

```
git add frontend/src/pages/admin/PropertiesPage.tsx frontend/src/pages/admin/PropertyPage.tsx frontend/src/pages/admin/PropertyFormPage.tsx
git commit -m "feat(frontend): tambah halaman kelola properti"
```

**Commit 4.** Tes: `npm run typecheck`

```
git add frontend/src/pages/admin/UnitFormPage.tsx
git commit -m "feat(frontend): tambah halaman kelola kamar dan rumah"
```

**Commit 5.** Tes: `npm test`, lalu `npm run dev`

```
git add frontend/src
git commit -m "feat(frontend): sambungkan halaman properti dan galeri foto"
git push -u origin tahap-4-frontend
```

## Yang dicek saat review

Backend:

- [ ] `/api/v1/admin/properties` tanpa login dijawab 401
- [ ] `CLOUDINARY_API_SECRET` tidak ada di kode maupun log
- [ ] File selain JPG, PNG, dan WebP ditolak, walau namanya diganti menjadi `.jpg`

Frontend:

- [ ] Tambah properti, tambah kamar, unggah foto, lalu semuanya tampil di `/cari`
- [ ] Foto yang dijadikan sampul muncul di hasil pencarian
- [ ] Properti yang masih punya kamar tidak bisa dihapus, dan alasannya jelas
- [ ] Hapus foto di website, lalu cek fotonya juga hilang di Cloudinary

## Cara kerjanya

1. `requireRole` dipasang di grup `/admin`, bukan di tiap endpoint. Tes `TestEveryAdminRouteIsLocked` memeriksa semua endpoint admin, termasuk yang baru ditambahkan nanti.
2. Foto dikecilkan di browser, dikirim ke backend, lalu diteruskan ke Cloudinary dengan tanda tangan. API secret hanya ada di backend.
3. Database hanya menyimpan ID foto. Alamat gambarnya disusun saat dibutuhkan, dengan ukuran sesuai tempat tampilnya.
4. Saat menghapus, data di database dihapus dulu, baru filenya. Kalau langkah kedua gagal, yang tersisa hanya file tak terpakai, bukan gambar rusak di website.
5. Unit dan fasilitasnya disimpan dalam satu perintah SQL, jadi tidak mungkin tersimpan setengah.

## Pertanyaan latihan wawancara

1. Kenapa jenis file diperiksa dari isinya, bukan dari nama atau `Content-Type`?
2. Unggahan ke Cloudinary berhasil, tapi penyimpanan ke database gagal. Apa yang terjadi?
3. Kenapa alamat halaman (`slug`) tidak ikut berubah saat nama kos diganti?
