# Kosduls

Website untuk mencari, menyewa, dan mengelola kos serta kontrakan.

**Website:** https://kosduls.farelkdhfi.workers.dev

| Bagian | Teknologi | Tempat jalan |
|---|---|---|
| `backend/` | Go, Gin, pgx, sqlc, goose | Railway |
| `frontend/` | React, TypeScript, Vite, Tailwind CSS | Cloudflare Workers |
| Database | PostgreSQL | Neon |
| Foto | Cloudinary | Cloudinary |

Daftar endpoint ada di [docs/api.md](docs/api.md).

## Menjalankan di komputer sendiri

Butuh Go (versi di `backend/go.mod`), Node.js 22, dan satu database Neon.

**Backend**

1. Masuk ke folder `backend`, salin `.env.example` menjadi `.env`, lalu isi alamat database dari Neon dan kunci dari Cloudinary. Tanpa Cloudinary aplikasi tetap jalan, tapi foto tidak bisa diunggah.
2. `go run ./cmd/migrate up`
3. `go run ./cmd/seed` (sekali saja, untuk mengisi data contoh)
4. `go run ./cmd/api`
5. Buka http://localhost:8080/api/v1/health/ready

**Frontend** (di terminal lain)

1. Masuk ke folder `frontend`, lalu `npm install`
2. `npm run dev`
3. Buka http://localhost:5173

## Akun

Tidak ada halaman pendaftaran. Akun dibuat dari terminal, di folder `backend`:

- `go run ./cmd/user create-owner` membuat akun pemilik
- `go run ./cmd/user create-tenant` membuat akun penyewa untuk percobaan. Sehari-hari, pemilik menambah penyewa lewat website
- `go run ./cmd/user reset-password` mengganti password yang lupa dan mengeluarkan semua perangkat

## Tes

- Backend: `go test ./...`. Tes database hanya jalan kalau `TEST_DATABASE_URL` diisi. Tes itu menghapus isi database, jadi pakai database khusus tes. Di GitHub Actions, tes ini selalu jalan.
- Frontend: `npm run lint`, `npm test`, `npm run build`

## Mengubah database

Tambah file baru di `backend/internal/database/migrations`. Jangan mengubah file migrasi yang sudah masuk `main`. Setelah mengubah `queries/`, pasang sqlc (`go install github.com/sqlc-dev/sqlc/cmd/sqlc@v1.32.0`), lalu jalankan `sqlc generate` di folder `backend`.

## Rilis

Langkah rilis, pembaruan, dan cadangan database ada di [docs/rilis.md](docs/rilis.md). Panduan untuk pemilik kos ada di [docs/panduan-pemilik.md](docs/panduan-pemilik.md).

## Keputusan teknis

- **Satu domain untuk website dan API.** Worker di Cloudflare meneruskan `/api/*` ke backend. Cookie login jadi lebih sederhana dan tidak perlu CORS.
- **Status "terisi" dan "lunas" dihitung, tidak disimpan.** Sumbernya sewa aktif dan pembayaran yang diterima, jadi tidak ada dua data yang bisa saling berbeda.
- **Filter pencarian disimpan di alamat halaman.** Hasil pencarian bisa dibagikan, dan tombol kembali di browser tetap berfungsi.
- **Aturan penting dijaga database.** Satu unit hanya punya satu sewa aktif, dan satu tagihan hanya punya satu pembayaran yang menunggu atau diterima, walau permintaan datang bersamaan.
- **Sesi disimpan di database, bukan JWT.** Keluar, ganti password, dan menonaktifkan akun langsung berlaku di semua perangkat.
- **Percobaan login dibatasi lewat database**, karena hitungan di memori hilang setiap kali server dimulai ulang.
- **Foto dikecilkan di browser sebelum diunggah.** Unggahan lebih cepat di sinyal lemah, dan lokasi GPS di dalam foto ikut hilang.
- **Harga dan jatuh tempo disalin ke data sewa.** Mengubah harga kamar atau pengaturan tidak mengubah sewa yang sedang berjalan.
- **Tagihan dibuat saat halamannya dibuka, bukan lewat jadwal.** Server gratis bisa tidur saat tidak ada pengunjung, sedangkan perintah pembuatannya aman dijalankan berkali-kali.
- **Bukti bayar dan foto keluhan tidak punya alamat publik.** Gambarnya diambil lewat backend setelah pemiliknya diperiksa.
- **Laporan diunduh sebagai Excel, bukan CSV.** Pemisah kolom CSV tergantung pengaturan bahasa komputer, jadi sering berantakan saat dibuka.
- **Di produksi, backend hanya menerima permintaan dari worker.** Buktinya `PROXY_SECRET`. Tanpa itu, alamat IP pengunjung tidak bisa dipercaya dan batas percobaan login bisa dilewati.
- **Halaman pemilik dan penyewa diunduh terpisah**, jadi pencari kos tidak ikut mengunduh kodenya.
- **Uang disimpan sebagai bilangan bulat rupiah**, supaya tidak ada selisih pembulatan.
