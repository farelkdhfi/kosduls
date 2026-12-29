# Panduan commit tahap 5

Pengaturan pemilik, permintaan survei dan booking, akun penyewa, serta sewa. Jalankan perintah git dari folder utama repo. Commit setelah kode dibaca dan dites.

## 1. Backend (Farel)

**Commit 1.** Baca bagian tahap 5 di `docs/api.md`

```
git add docs README.md
git commit -m "docs: tambah kontrak API permintaan, penyewa, dan sewa"
```

**Commit 2.** Tes dari folder `backend`: `go run ./cmd/migrate up`

```
git add backend/internal/database backend/queries backend/internal/db
git commit -m "feat(backend): tambah tabel pengaturan serta query penyewa dan sewa"
```

**Commit 3.** Tes dari folder `backend`: `go build ./...`

```
git add backend/internal/server/validate.go backend/internal/server/response.go backend/internal/server/catalog.go backend/internal/server/auth.go backend/internal/server/settings.go backend/internal/server/inquiries.go
git commit -m "feat(backend): tambah pengaturan pemilik dan permintaan survei"
```

**Commit 4.** Tes dari folder `backend`: `go test ./...`, lalu `go run ./cmd/api`

```
git add backend/internal/auth backend/internal/server/tenants.go backend/internal/server/leases.go backend/internal/server/server.go
git commit -m "feat(backend): tambah akun penyewa serta mulai dan akhiri sewa"
```

**Commit 5.** Tes dari folder `backend`: `go test ./internal/server`

```
git add backend/internal/server/tenancy_test.go
git commit -m "test(backend): uji alur sewa, termasuk permintaan bersamaan"
git push -u origin tahap-5-backend
```

## 2. Frontend (Ardhi)

**Commit 1.** Tes dari folder `frontend`: `npm run typecheck`

```
git add frontend/src/lib/admin.ts frontend/src/lib/catalog.ts frontend/src/lib/dates.ts frontend/src/lib/tenancy.ts
git commit -m "feat(frontend): tambah data permintaan, penyewa, dan sewa"
```

**Commit 2.** Tes: `npm run typecheck`

```
git add frontend/src/components frontend/src/lib/site.ts frontend/src/pages/UnitPage.tsx frontend/src/pages/SearchPage.tsx
git commit -m "feat(frontend): tambah formulir survei di halaman hunian"
```

**Commit 3.** Tes: `npm run typecheck`

```
git add frontend/src/pages/admin/InquiriesPage.tsx frontend/src/pages/admin/SettingsPage.tsx
git commit -m "feat(frontend): tambah halaman permintaan dan pengaturan"
```

**Commit 4.** Tes: `npm run typecheck`

```
git add frontend/src/pages/admin/TenantsPage.tsx frontend/src/pages/admin/NewTenantPage.tsx frontend/src/pages/admin/TenantPage.tsx
git commit -m "feat(frontend): tambah halaman penyewa dan sewa"
```

**Commit 5.** Tes: `npm test`, lalu `npm run dev`

```
git add frontend/src
git commit -m "feat(frontend): sambungkan halaman penyewa ke menu pemilik"
git push -u origin tahap-5-frontend
```

## Yang dicek saat review

Backend:

- [ ] `/api/v1/site` hanya berisi nomor WhatsApp, tanpa pengaturan lain
- [ ] Kamar yang sudah disewa tidak bisa disewakan lagi (409)
- [ ] `/api/v1/admin/tenants/{id}` dengan ID pemilik dijawab 404

Frontend:

- [ ] Isi nomor WhatsApp di Pengaturan, lalu tombolnya muncul di halaman kamar
- [ ] Ajukan survei tanpa login, lalu permintaannya muncul di halaman pemilik
- [ ] Mulai sewa, lalu kamar tampil "Terisi" di `/cari`. Akhiri sewa, lalu kembali "Kosong"
- [ ] Ubah jatuh tempo di Pengaturan, lalu pilihan awalnya ikut berubah saat memulai sewa baru

## Cara kerjanya

1. Tabel `settings` hanya bisa berisi satu baris. Isinya dipakai sebagai nilai awal saat sewa dibuat, lalu disalin ke data sewa.
2. Nomor telepon disamakan bentuknya oleh `parsePhone` sebelum disimpan, jadi nomor yang sama tidak bisa mengirim permintaan ganda dengan cara penulisan berbeda.
3. Password awal penyewa dibuat acak dan hanya muncul sekali. Yang tersimpan cuma hash-nya, jadi pemilik pun tidak bisa melihatnya lagi.
4. Yang mencegah satu kamar disewa dua kali adalah unique index di database. Tes `TestOnlyOneLeaseWinsAtTheSameTime` mengirim 8 permintaan bersamaan untuk membuktikannya.
5. Tanggal dihitung dalam WIB, karena server Cloud Run memakai UTC yang tertinggal 7 jam.

## Pertanyaan latihan wawancara

1. Kenapa memeriksa "kamar masih kosong" di kode Go saja tidak cukup?
2. Kenapa harga sewa disalin ke tabel `leases`, padahal sudah ada di tabel `units`?
3. Jam 3 pagi WIB, tanggal berapa menurut server yang memakai UTC? Apa akibatnya kalau tidak diurus?
