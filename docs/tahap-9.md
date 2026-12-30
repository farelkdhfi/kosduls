# Panduan commit tahap 9

Pemeriksaan sebelum rilis. Tahap ini tidak menambah fitur dan tidak punya migrasi baru. Jalankan perintah git dari folder utama repo. Commit setelah kode dibaca dan dites.

## Yang diperiksa dan diperbaiki

| Temuan | Perbaikan |
|---|---|
| Saat internet putus, tombol berhenti di "Tunggu sebentar..." tanpa pesan | Langsung tampil pesan untuk memeriksa koneksi |
| Belum ada header keamanan, jadi website bisa ditempel di website lain | `frontend/public/_headers` |
| Alamat backend bisa dibuka langsung tanpa lewat worker | Ditolak di mode produksi, kecuali `/health` |
| Halaman yang masih terbuka bisa rusak setelah website diperbarui | Dimuat ulang sekali secara otomatis |
| Pencari kos ikut mengunduh kode halaman pemilik | Diunduh terpisah saat dibuka |
| Kalau server panic, log tidak menyebut baris kode yang rusak | Lokasinya ikut dicatat |
| Komentar dan README masih menyebut Google Cloud Run | Disesuaikan, karena backend akan dipasang di Render |
| Urutan judul dan tabel laporan kurang ramah pembaca layar dan keyboard | Diperbaiki, lalu dicek dengan axe |
| `robots.txt` belum ada | Halaman pemilik dan penyewa tidak ditelusuri mesin pencari |

## 1. Backend (Farel)

**Commit 1.** Baca dokumen ini

```
git add docs README.md
git commit -m "docs: catat hasil pemeriksaan sebelum rilis"
```

**Commit 2.** Tes dari folder `backend`: `go test ./...`

```
git add backend/internal/server/auth.go backend/internal/server/server.go backend/internal/server/auth_test.go
git commit -m "feat(backend): tolak permintaan yang tidak lewat worker di produksi"
```

**Commit 3.** Tes dari folder `backend`: `go test ./...`

```
git add backend/internal/server/middleware.go
git commit -m "feat(backend): catat lokasi kode saat server panic"
```

**Commit 4.** Tes dari folder `backend`: `go test ./...`, lalu `go run ./cmd/api`

```
git add backend
git commit -m "docs(backend): sesuaikan komentar setelah pindah ke Render"
git push -u origin tahap-9-backend
```

## 2. Frontend (Ardhi)

**Commit 1.** Tes dari folder `frontend`: `npm run typecheck`

```
git add frontend/src/lib/queryClient.ts frontend/src/pages/auth.test.tsx
git commit -m "fix(frontend): beri tahu pengunjung saat internet putus"
```

**Commit 2.** Tes: `npm test`

```
git add frontend/vite.config.ts frontend/src/test-setup.ts frontend/src/routes.tsx frontend/src/routes.test.tsx frontend/src/main.tsx frontend/src/lib frontend/src/pages/ErrorPages.tsx frontend/src/pages/admin frontend/src/pages/tenant
git commit -m "perf(frontend): unduh halaman pemilik dan penyewa saat dibuka"
```

**Commit 3.** Tes: `npm test`

```
git add frontend/src
git commit -m "fix(frontend): perbaiki urutan judul dan tabel untuk pembaca layar"
```

**Commit 4.** Tes: `npm run build`

```
git add frontend/public frontend/index.html
git commit -m "feat(frontend): tambah header keamanan dan robots.txt"
git push -u origin tahap-9-frontend
```

## Percobaan dari HP asli

Dikerjakan setelah website online di tahap 10, karena server di komputer sendiri tidak bisa dibuka dari HP.

- [ ] Cari kamar, buka detailnya, lalu ajukan survei
- [ ] Pemilik menerima permintaan, menambah penyewa, dan membuat sewa
- [ ] Penyewa masuk dengan password awal, menggantinya, lalu mengirim bukti bayar dari galeri HP
- [ ] Pemilik menerima bukti, lalu penyewa mengunduh kwitansi
- [ ] Penyewa mengirim keluhan dengan foto kamera, lalu pemilik membalas
- [ ] Laporan Excel bisa dibuka di HP dan laptop
- [ ] Matikan internet, tekan satu tombol, dan pastikan muncul pesan

## Yang dicek saat review

- [ ] Backend: `/api/v1/health` tetap bisa dibuka langsung, yang lain tidak (hanya di produksi)
- [ ] Frontend: alamat gambar di `_headers` hanya Cloudinary dan OpenStreetMap
- [ ] Frontend: di DevTools bagian Network, file `admin-*.js` tidak terunduh di beranda

## Pertanyaan latihan wawancara

1. Apa yang dicegah `frame-ancestors 'none'`, dan bagaimana serangannya terjadi?
2. Kenapa alamat IP dari header tidak boleh langsung dipercaya?
3. Apa itu code splitting, dan apa risikonya setelah website diperbarui?
