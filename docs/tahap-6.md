# Panduan commit tahap 6

Tagihan otomatis, bukti bayar, dan kwitansi. Jalankan perintah git dari folder utama repo. Commit setelah kode dibaca dan dites.

## Aturan tagihan

Tunjukkan bagian ini ke pemilik kos dan pastikan dia setuju:

- Satu tagihan per bulan untuk tiap sewa. Muncul 7 hari sebelum jatuh tempo, dan bisa diubah di Pengaturan.
- Kalau jatuh tempo mengikuti tanggal masuk, setiap tagihan bernilai penuh.
- Kalau jatuh tempo disamakan untuk semua penyewa, bulan pertama dihitung per hari sampai akhir bulan dan dibulatkan ke ribuan.
- Jatuh tempo pertama tidak pernah sebelum tanggal masuk.
- Sewa lama yang baru dicatat hanya ditagih mulai bulan pencatatannya.
- Tidak ada denda. Tagihan yang lewat jatuh tempo ditandai "Telat".
- Saat sewa diakhiri, tagihan setelah tanggal keluar dibatalkan. Tunggakan sebelumnya tetap ada.

## 1. Backend (Farel)

**Commit 1.** Baca bagian tahap 6 di `docs/api.md`

```
git add docs README.md
git commit -m "docs: tambah kontrak API dan aturan tagihan"
```

**Commit 2.** Tes dari folder `backend`: `go run ./cmd/migrate up`

```
git add backend/internal/database backend/queries backend/internal/db
git commit -m "feat(backend): tambah query tagihan otomatis dan pembayaran"
```

**Commit 3.** Tes dari folder `backend`: `go test ./internal/media`

```
git add backend/internal/media
git commit -m "feat(backend): simpan gambar privat di Cloudinary"
```

**Commit 4.** Tes dari folder `backend`: `go build ./...`

```
git add backend/internal/server/invoices.go backend/internal/server/settings.go backend/internal/server/leases.go
git commit -m "feat(backend): tambah tagihan dan pengaturan rekening"
```

**Commit 5.** Tes dari folder `backend`: `go test ./...`, lalu `go run ./cmd/api`

```
git add backend/go.mod backend/go.sum backend/internal/server/payments.go backend/internal/server/receipt.go backend/internal/server/admin_photos.go backend/internal/server/middleware.go backend/internal/server/server.go backend/internal/server/admin_test.go
git commit -m "feat(backend): tambah bukti bayar, pemeriksaan, dan kwitansi PDF"
```

**Commit 6.** Tes dari folder `backend`: `go test ./internal/server`

```
git add backend/internal/server/billing_test.go
git commit -m "test(backend): uji aturan tagihan dan kerahasiaan bukti bayar"
git push -u origin tahap-6-backend
```

## 2. Frontend (Ardhi)

**Commit 1.** Tes dari folder `frontend`: `npm test`

```
git add frontend/src/lib frontend/src/pages/admin/SettingsPage.tsx frontend/src/pages/admin/tenancy.test.tsx
git commit -m "feat(frontend): tambah data tagihan dan pengaturan rekening"
```

**Commit 2.** Tes: `npm run typecheck`

```
git add frontend/src/components
git commit -m "feat(frontend): tambah dialog formulir dan penanda status tagihan"
```

**Commit 3.** Tes: `npm run typecheck`

```
git add frontend/src/pages/admin/InvoicesPage.tsx frontend/src/pages/admin/PaymentsPage.tsx
git commit -m "feat(frontend): tambah halaman tagihan dan bukti bayar pemilik"
```

**Commit 4.** Tes: `npm run typecheck`

```
git add frontend/src/pages/tenant
git commit -m "feat(frontend): tambah halaman tagihan penyewa"
```

**Commit 5.** Tes: `npm test`, lalu `npm run dev`

```
git add frontend/src
git commit -m "feat(frontend): sambungkan halaman tagihan ke menu"
git push -u origin tahap-6-frontend
```

## Yang dicek saat review

Backend:

- [ ] Muat ulang daftar tagihan beberapa kali, jumlahnya tidak bertambah
- [ ] `/api/v1/payments/1/proof` tanpa login dijawab 401
- [ ] Bukti bayar di Cloudinary bertipe `authenticated`, bukan `upload`

Frontend:

- [ ] Penyewa mengirim bukti, pemilik menerima, lalu keduanya bisa mengunduh kwitansi
- [ ] Bukti yang ditolak menampilkan alasannya, dan penyewa bisa mengirim lagi
- [ ] Buka alamat bukti bayar milik penyewa lain: hasilnya "tidak ditemukan"
- [ ] Pesan pengingat WhatsApp menyebut jumlah, tanggal, dan rekening yang benar

## Cara kerjanya

1. `GenerateInvoices` adalah satu perintah SQL yang mencari tagihan yang sudah waktunya muncul, lalu menyimpannya dengan `ON CONFLICT DO NOTHING`. Dijalankan seribu kali pun hasilnya sama.
2. Status tagihan dihitung di view `invoice_overview` dari pembayaran dan tanggal hari ini. Tidak ada proses malam hari yang harus mengubah "belum bayar" menjadi "telat".
3. Bukti bayar disimpan bertipe `authenticated`. Backend mengunduhnya dengan tautan yang berlaku satu menit, lalu meneruskannya ke browser setelah memeriksa siapa yang meminta.
4. Unique index `payments_one_open_per_invoice` memastikan satu tagihan hanya punya satu pembayaran yang menunggu atau diterima, walau pemilik dan penyewa menekan tombol bersamaan.
5. Pembayaran tidak pernah dihapus. Yang keliru ditandai ditolak beserta alasannya, jadi jejaknya tetap ada.

## Pertanyaan latihan wawancara

1. Apa arti idempoten, dan di mana sifat itu dipakai di tahap ini?
2. Penyewa menebak nomor pembayaran orang lain. Kenapa jawabannya 404, bukan 403?
3. Kenapa status "telat" tidak disimpan sebagai kolom?
