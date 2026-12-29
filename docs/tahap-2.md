# Panduan commit tahap 2

Katalog publik: daftar hunian, pencarian, filter, peta, dan halaman detail. Jalankan perintah git dari folder utama repo. Commit setelah kode dibaca dan dites.

## 1. Backend (Farel)

```
git switch main
git pull
git switch -c tahap-2-backend
```

Salin isi zip backend ke folder repo, lalu pilih untuk menimpa file yang sama.

**Commit 1.** Baca perubahan di `docs/api.md`

```
git add docs README.md
git commit -m "docs: lengkapi kontrak API katalog"
```

**Commit 2.** Tes dari folder `backend`: `go run ./cmd/migrate up`

```
git add backend/internal/database/migrations backend/queries backend/internal/db
git commit -m "feat(backend): tambah view dan query katalog"
```

**Commit 3.** Tes dari folder `backend`: `go run ./cmd/seed`

```
git add backend/cmd/seed backend/internal/database/catalog_test.go
git commit -m "feat(backend): tambah data contoh dan tes filter katalog"
```

**Commit 4.** Tes dari folder `backend`: `go test ./...`, lalu `go run ./cmd/api` dan buka http://localhost:8080/api/v1/units?type=kos

```
git add backend/internal/server
git commit -m "feat(backend): tambah endpoint daftar dan detail hunian"
git push -u origin tahap-2-backend
```

## 2. Frontend (Ardhi)

```
git switch main
git pull
git switch -c tahap-2-frontend
```

Salin isi zip frontend ke folder repo, timpa file yang sama, lalu jalankan `npm install` di folder `frontend`. Backend harus menyala supaya datanya tampil.

**Commit 1.** Tes dari folder `frontend`: `npm test`

```
git add frontend/package.json frontend/package-lock.json frontend/src/lib frontend/src/main.tsx
git commit -m "feat(frontend): tambah pengambilan data katalog dan filter di alamat"
```

**Commit 2.** Tes: `npm run typecheck`

```
git add frontend/src/components frontend/src/styles
git commit -m "feat(frontend): tambah kartu hunian, panel filter, dan peta"
```

**Commit 3.** Tes: `npm run typecheck`

```
git add frontend/src/pages/SearchPage.tsx
git commit -m "feat(frontend): tambah halaman pencarian"
```

**Commit 4.** Tes: `npm run typecheck`

```
git add frontend/src/pages/UnitPage.tsx
git commit -m "feat(frontend): tambah halaman detail hunian"
```

**Commit 5.** Tes: `npm test`, lalu `npm run dev`

```
git add frontend/src
git commit -m "feat(frontend): sambungkan katalog ke menu dan beranda"
git push -u origin tahap-2-frontend
```

## Yang dicek saat review

Backend:

- [ ] Kamar 2 di Kos Contoh Melati berstatus `terisi`, padahal tidak ada kolom `terisi` di tabel `units`
- [ ] "Kos Contoh Belum Tampil" tidak muncul di daftar maupun lewat alamat detailnya
- [ ] `/api/v1/units?type=x` dijawab 422 dengan penjelasan

Frontend:

- [ ] Ubah beberapa filter, salin alamatnya ke tab baru, hasilnya harus sama
- [ ] Tombol kembali di browser mengembalikan filter sebelumnya
- [ ] Peta tampil dan penandanya bisa diklik
- [ ] Matikan backend, lalu muat ulang `/cari`. Harus ada pesan gagal dan tombol "Coba lagi"

## Cara kerjanya

1. View `unit_catalog` menggabungkan unit, properti, dan fasilitas, lalu menghitung statusnya. Semua halaman membaca dari satu tempat ini.
2. `parseCatalogQuery` memeriksa semua filter sebelum menyentuh database. Nilai yang lolos dikirim sebagai parameter terpisah dari SQL, jadi tidak bisa dipakai untuk SQL injection.
3. Di frontend, alamat halaman adalah satu-satunya tempat filter disimpan. `readFilters` membacanya, `toApiQuery` menerjemahkannya untuk API.
4. TanStack Query menyimpan hasil selama satu menit, jadi kembali ke pencarian sebelumnya terasa langsung.
5. Leaflet baru diunduh saat peta dibuka, supaya halaman lain tetap ringan.

## Pertanyaan latihan wawancara

1. Kenapa filter disimpan di alamat halaman, bukan di `useState`?
2. Apa yang terjadi kalau pengunjung mencari `%` atau `'; DROP TABLE units; --`?
3. Paginasi di sini memakai `LIMIT` dan `OFFSET`. Kapan cara ini mulai lambat, dan apa penggantinya?
