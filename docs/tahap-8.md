# Panduan commit tahap 8

Halaman utama penyewa dan keluhan kerusakan. Jalankan perintah git dari folder utama repo. Commit setelah kode dibaca dan dites. Tahap ini tidak punya migrasi baru, karena tabel `complaints` sudah dibuat di tahap 2.

## 1. Backend (Farel)

**Commit 1.** Baca bagian tahap 8 di `docs/api.md`

```
git add docs README.md
git commit -m "docs: tambah kontrak API penyewa dan keluhan"
```

**Commit 2.** Tes dari folder `backend`: `go build ./...`

```
git add backend/queries backend/internal/db
git commit -m "feat(backend): tambah query sewa penyewa dan keluhan"
```

**Commit 3.** Tes dari folder `backend`: `go test ./...`

```
git add backend/internal/server/response.go backend/internal/server/payments.go backend/internal/server/admin_photos.go backend/internal/server/validate.go
git commit -m "refactor(backend): pakai ulang pengiriman gambar privat"
```

**Commit 4.** Tes dari folder `backend`: `go test ./...`, lalu `go run ./cmd/api`

```
git add backend/internal/server/complaints.go backend/internal/server/middleware.go backend/internal/server/reports.go backend/internal/server/server.go
git commit -m "feat(backend): tambah keluhan penyewa dengan foto privat"
```

**Commit 5.** Tes dari folder `backend`: `go test ./internal/server`

```
git add backend/internal/server/complaints_test.go backend/internal/server/server_test.go
git commit -m "test(backend): uji hak akses keluhan dan permintaan yang dibatalkan"
git push -u origin tahap-8-backend
```

## 2. Frontend (Ardhi)

`frontend/src/pages/UpcomingPage.tsx` sudah tidak dipakai. Hapus filenya sebelum mulai. Penghapusannya ikut tercatat di commit terakhir.

**Commit 1.** Tes dari folder `frontend`: `npm run typecheck`

```
git add frontend/src/lib/complaints.ts frontend/src/components/ComplaintBadge.tsx
git commit -m "feat(frontend): tambah data sewa penyewa dan keluhan"
```

**Commit 2.** Tes: `npm run typecheck`

```
git add frontend/src/pages/tenant
git commit -m "feat(frontend): tambah halaman hunian dan keluhan penyewa"
```

**Commit 3.** Tes: `npm run typecheck`

```
git add frontend/src/pages/admin frontend/src/lib/reports.ts
git commit -m "feat(frontend): tambah halaman keluhan untuk pemilik"
```

**Commit 4.** Tes: `npm test`, lalu `npm run dev`

```
git add frontend/src
git commit -m "feat(frontend): sambungkan keluhan dan hapus halaman sementara"
git push -u origin tahap-8-frontend
```

## Yang dicek saat review

Backend:

- [ ] Penyewa tidak bisa membuka foto atau mengirim keluhan untuk hunian orang lain
- [ ] Foto keluhan memakai `UploadPrivate`, bukan `Upload`

Frontend:

- [ ] Kirim keluhan dengan foto dari HP, lalu fotonya terlihat di halaman pemilik
- [ ] Balasan pemilik terlihat oleh penyewa setelah halamannya dibuka lagi
- [ ] Tidak ada lagi menu yang membuka halaman "sedang dibuat"

## Cara kerjanya

1. Hak kirim keluhan diperiksa di perintah `INSERT ... SELECT`. Baris hanya tersimpan kalau sewanya milik penyewa itu dan masih berjalan, jadi pemeriksaan dan penyimpanan terjadi bersamaan.
2. Foto diunggah sebelum keluhannya disimpan. Kalau penyimpanan gagal, fotonya dihapus lagi.
3. Foto orang lain dijawab 404, bukan 403, supaya orang tidak bisa menebak nomor keluhan mana yang ada.
4. Satu penyewa paling banyak punya 10 keluhan yang belum selesai, supaya penyimpanan foto tidak bisa dipenuhi satu akun. Angkanya ada di `maxOpenComplaints`.
5. Permintaan yang dibatalkan browser dicatat dengan status 499, bukan 500. Dengan begitu, error di log berarti memang ada yang rusak.

## Pertanyaan latihan wawancara

1. Kenapa foto milik orang lain dijawab 404, bukan 403?
2. Apa itu race condition, dan bagaimana `INSERT ... SELECT` mencegahnya di sini?
3. Setelah pemilik mengubah status, dari mana halaman tahu bahwa datanya harus diambil ulang?
