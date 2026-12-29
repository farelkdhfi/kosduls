# Panduan commit tahap 7

Ringkasan, pengeluaran, laporan, dan log aktivitas. Jalankan perintah git dari folder utama repo. Commit setelah kode dibaca dan dites. Tahap ini tidak punya migrasi baru.

## 1. Backend (Farel)

**Commit 1.** Baca bagian tahap 7 di `docs/api.md`

```
git add docs README.md
git commit -m "docs: tambah kontrak API ringkasan dan laporan"
```

**Commit 2.** Tes dari folder `backend`: `go build ./...`

```
git add backend/queries backend/internal/db
git commit -m "feat(backend): tambah query laporan, pengeluaran, dan aktivitas"
```

**Commit 3.** Tes dari folder `backend`: `go build ./...`

```
git add backend/internal/server/expenses.go
git commit -m "feat(backend): tambah pencatatan pengeluaran"
```

**Commit 4.** Tes dari folder `backend`: `go test ./...`, lalu `go run ./cmd/api`

```
git add backend/go.mod backend/go.sum backend/internal/server/reports.go backend/internal/server/receipt.go backend/internal/server/server.go
git commit -m "feat(backend): tambah ringkasan, laporan Excel, dan log aktivitas"
```

**Commit 5.** Tes dari folder `backend`: `go test ./internal/server`

```
git add backend/internal/server/reports_test.go
git commit -m "test(backend): uji angka laporan dan isi file Excel"
git push -u origin tahap-7-backend
```

## 2. Frontend (Ardhi)

**Commit 1.** Tes dari folder `frontend`: `npm run typecheck`

```
git add frontend/src/lib frontend/src/styles frontend/src/components
git commit -m "feat(frontend): tambah data laporan dan grafik uang masuk keluar"
```

**Commit 2.** Tes: `npm run typecheck`

```
git add frontend/src/pages/admin/SummaryPage.tsx frontend/src/pages/admin/ReportsPage.tsx
git commit -m "feat(frontend): tambah halaman ringkasan dan laporan"
```

**Commit 3.** Tes: `npm run typecheck`

```
git add frontend/src/pages/admin/ExpensesPage.tsx frontend/src/pages/admin/ActivityPage.tsx
git commit -m "feat(frontend): tambah halaman pengeluaran dan aktivitas"
```

**Commit 4.** Tes: `npm test`, lalu `npm run dev`

```
git add frontend/src
git commit -m "feat(frontend): sambungkan halaman laporan ke menu"
git push -u origin tahap-7-frontend
```

## Yang dicek saat review

Backend:

- [ ] Bukti yang belum diterima tidak ikut dihitung sebagai pemasukan
- [ ] File Excel bisa dibuka, dan totalnya sama dengan yang di website

Frontend:

- [ ] Catat pengeluaran, lalu angkanya berubah di Ringkasan dan Laporan
- [ ] Halaman Laporan tidak melebar keluar layar di HP
- [ ] Setiap baris di "Perlu diurus" membuka halaman yang tepat

## Cara kerjanya

1. `generate_series` di PostgreSQL membuat deretan bulan lebih dulu, baru dicocokkan dengan transaksi. Karena itu, bulan tanpa transaksi tetap muncul dengan nilai nol.
2. Pengeluaran dan pemasukan disimpan di tabel berbeda, lalu digabung dengan `UNION ALL` untuk rincian Excel.
3. Total di Excel ditulis sebagai angka jadi, karena sebagian aplikasi HP tidak menghitung rumus.
4. Log aktivitas hanya menyimpan jenis tindakan dan ID datanya. Kalimatnya disusun di frontend, jadi gaya bahasanya bisa diubah tanpa menyentuh data lama.
5. Grafik dibuat dengan HTML dan CSS tanpa library, karena bentuknya sederhana. Pembaca layar memakai tabel di bawahnya.

## Pertanyaan latihan wawancara

1. Sewa Januari dibayar 2 Februari. Masuk laporan bulan apa, dan kenapa?
2. Apa bedanya `UNION` dan `UNION ALL`? Apa yang salah kalau di laporan ini dipakai `UNION`?
3. Kapan grafik sebaiknya memakai library seperti Recharts, dan kapan cukup dibuat sendiri?
