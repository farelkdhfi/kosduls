# Kosduls

Aplikasi web untuk memasarkan dan mengelola kos serta kontrakan. Calon penyewa mencari unit dan mengajukan survei. Pemilik mengurus unit, penyewa, tagihan, pembayaran, dan laporan keuangan. Penyewa melihat tagihan, mengirim bukti bayar, dan melaporkan kerusakan.

**Website:** https://kosduls.sewakos.workers.dev

![Beranda pemilik dengan tagihan yang menunggu dibayar](docs/images/beranda.png)

## Fitur

**Pengunjung**

- Pencarian dengan saringan harga, fasilitas, dan ketersediaan, dalam bentuk daftar atau peta
- Detail unit dengan galeri foto, peraturan, dan lokasi
- Pengajuan survei atau booking tanpa membuat akun

**Pemilik**

- Beranda berisi yang perlu diurus, dengan pembayaran yang bisa dicatat langsung dari sana
- Kamar dan rumah dalam satu tabel: harga, jenis unit, status, penyewa, jatuh tempo, dan tunggakan
- Tagihan sewa otomatis, ditambah tagihan lain yang dibuat sendiri
- Pembayaran penuh atau sebagian, transfer atau tunai, dengan kwitansi PDF
- Jatuh tempo berbeda untuk tiap penyewa, penghuni gratis, dan penyewa yang dicatat tanpa akun
- Laporan per bulan, per tahun, atau periode bebas. Kos dan kontrakan bisa dipisah atau digabung, lalu diunduh sebagai Excel atau dicetak
- Pengeluaran, keluhan, permintaan survei, dan riwayat aktivitas
- Foto unit dan gambar beranda yang bisa diganti sendiri, dengan rasio tetap supaya tata letaknya terjaga

**Penyewa**

- Tagihan, sisa pembayaran, dan kwitansi
- Pengiriman bukti transfer langsung dari HP
- Laporan kerusakan dengan foto dan balasan pemilik

![Kamar dan rumah beserta penyewa dan jatuh temponya](docs/images/data-unit.png)

![Laporan keuangan dengan kontrakan dan kos bersebelahan](docs/images/laporan.png)

## Arsitektur

```mermaid
flowchart LR
    B[Browser] --> W[Cloudflare Workers<br/>React dan proxy API]
    W -->|/api/*| A[Railway<br/>Go dan Gin]
    A --> D[(Neon<br/>PostgreSQL)]
    A --> C[Cloudinary<br/>foto]
```

| Bagian | Teknologi |
|---|---|
| Backend | Go, Gin, pgx, sqlc, goose |
| Frontend | React, TypeScript, Vite, Tailwind CSS, TanStack Query, React Router |
| Database | PostgreSQL |
| Tes | Go test dengan PostgreSQL, Vitest, Testing Library |
| CI/CD | GitHub Actions, Railway, Cloudflare Workers |

## Keputusan teknis

**Keamanan**

- Website dan API berada di satu domain lewat worker, jadi cookie sesi bisa memakai `HttpOnly` dan `SameSite` tanpa CORS.
- Sesi disimpan di database. Keluar, ganti password, dan menonaktifkan akun langsung berlaku di semua perangkat.
- Password di-hash dengan Argon2id. Percobaan login dibatasi per email dan alamat IP.
- Di produksi, backend hanya menerima permintaan dari worker, dibuktikan dengan `PROXY_SECRET`.
- Bukti bayar dan foto keluhan tidak punya alamat publik. Gambarnya dikirim backend setelah hak aksesnya diperiksa.

**Ketepatan data**

- Aturan penting dijaga database: satu unit hanya punya satu sewa aktif, dan total pembayaran tidak bisa melebihi tagihan walau dicatat bersamaan.
- Status "terisi", "lunas", dan "telat" dihitung dari sewa dan pembayaran, tidak disimpan, jadi tidak ada dua data yang bisa saling berbeda.
- Harga dan jatuh tempo disalin ke data sewa. Mengubah harga unit tidak mengubah sewa yang sedang berjalan.
- Tagihan dibuat saat datanya dibuka dengan perintah yang aman diulang, jadi tidak bergantung pada penjadwal.
- Uang disimpan sebagai bilangan bulat rupiah, dan tanggal selalu dihitung dalam WIB.

**Pengalaman pengguna**

- Saringan disimpan di alamat halaman, jadi hasilnya bisa dibagikan dan tombol kembali tetap berfungsi.
- Foto dikecilkan di browser sebelum diunggah. Unggahan lebih cepat, dan lokasi GPS di dalam foto ikut hilang.
- Halaman pemilik dan penyewa diunduh terpisah dari halaman publik.

## Menjalankan secara lokal

Butuh Go (versi di `backend/go.mod`), Node.js 22, dan PostgreSQL.

**Backend**

```
cd backend
cp .env.example .env
go run ./cmd/migrate up
go run ./cmd/seed
go run ./cmd/user create-owner
go run ./cmd/api
```

Isi `.env` sebelum menjalankan migrasi. `cmd/seed` menambahkan data contoh. Tanpa Cloudinary, aplikasi tetap berjalan tapi foto tidak bisa diunggah.

**Frontend**

```
cd frontend
npm install
npm run dev
```

Buka http://localhost:5173.

## Tes

- Backend: `go test ./...`. Tes yang memakai database berjalan kalau `TEST_DATABASE_URL` diisi. Isinya dihapus, jadi gunakan database khusus tes.
- Frontend: `npm run lint`, `npm test`, `npm run build`

Setelah mengubah `backend/queries`, jalankan `sqlc generate` dengan sqlc v1.32.0. Perubahan struktur database selalu ditambahkan sebagai migrasi baru di `backend/internal/database/migrations`.

## Dokumentasi

- [Kontrak API](docs/api.md)
- [Panduan deployment dan operasional](docs/deployment.md)
- [Panduan pemilik](docs/panduan-pemilik.md)
