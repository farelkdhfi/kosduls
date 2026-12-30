# Panduan rilis

| Bagian | Tempat | Alamat |
|---|---|---|
| Website | Cloudflare Workers | https://kosduls.farelkdhfi.workers.dev |
| Backend | Railway, Singapore | https://kosduls-api-production.up.railway.app |
| Database | Neon, Singapore | Project khusus produksi, terpisah dari database percobaan |
| Foto | Cloudinary | |

Jangan pernah menulis password, alamat database, atau `PROXY_SECRET` di kode, commit, atau chat. Simpan di pengelola password.

## Rilis pertama

### 1. Database produksi

1. Di Neon, buat project baru `kosduls-produksi` di region Singapore. Jangan memakai database percobaan, karena isinya data contoh.
2. Klik **Connect** dan salin dua alamat: dengan **Connection pooling** menyala, dan dengan pooling mati.
3. Buka PowerShell baru di folder `backend`. Tempel alamatnya saat diminta.

```
$env:MIGRATION_DATABASE_URL = Read-Host "Alamat TANPA pooling"
$env:DATABASE_URL = Read-Host "Alamat DENGAN pooling"
go run ./cmd/migrate up
go run ./cmd/user create-owner
```

4. **Tutup jendela PowerShell itu.** Selama masih terbuka, semua perintah di dalamnya mengubah database produksi.

Jangan menjalankan `go run ./cmd/seed`. Perintah itu mengisi data contoh.

### 2. Website

Di folder `frontend`:

```
npx wrangler login
npm run deploy
```

Catat alamat yang muncul di akhir, misalnya `https://kosduls.nama.workers.dev`. Halamannya sudah tampil, tapi datanya belum ada karena backend belum menyala.

Buat kunci rahasia, lalu simpan di pengelola password:

```
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Pasang kuncinya di worker, tempel saat diminta:

```
npx wrangler secret put PROXY_SECRET
```

### 3. Backend

1. Masuk ke Railway dengan GitHub, klik **New Project > Deploy from GitHub repo**, lalu pilih `kosduls`. Deploy pertama gagal karena belum diatur. Itu normal.
2. Di **Settings**:

| Pengaturan | Isi |
|---|---|
| Root Directory | `/backend`, lalu klik centang supaya tersimpan |
| Region | Southeast Asia (Singapore), sama dengan database |
| Healthcheck Path | `/api/v1/health` |
| Wait for CI | Nyala, supaya versi baru hanya dipasang kalau tes lolos |

3. Di **Variables**:

| Nama | Isi |
|---|---|
| `APP_ENV` | `production` |
| `PORT` | `8080` |
| `DATABASE_URL` | Alamat produksi dengan pooling |
| `PUBLIC_ORIGIN` | Alamat website dari langkah 2, tanpa garis miring di akhir |
| `PROXY_SECRET` | Kunci yang sama persis dengan di worker |
| `CLOUDINARY_*` | Tiga nilai dari dashboard Cloudinary |

4. Klik **Deploy**. Perubahan Settings dan Variables baru berlaku setelah tombol ini ditekan.
5. Di **Settings > Networking**, klik **Generate Domain** dengan port `8080`.
6. Isi alamatnya ke `BACKEND_URL` di `frontend/wrangler.jsonc` lewat pull request, lalu jalankan `npm run deploy` lagi.

### 4. Pemeriksaan

- [ ] `https://kosduls-api-production.up.railway.app/api/v1/health` menjawab `ok`
- [ ] `https://kosduls-api-production.up.railway.app/api/v1/units` menjawab `direct_access`. Artinya API tidak bisa dipakai tanpa lewat website
- [ ] Beranda dan halaman cari tampil tanpa pesan error
- [ ] Pemilik bisa masuk dan mengunggah foto kamar
- [ ] Daftar percobaan dari HP di `docs/tahap-9.md`

## Memperbarui website

1. Kalau ada migrasi baru, jalankan dulu ke database produksi seperti di rilis pertama. Migrasi harus tetap cocok dengan kode versi lama, karena kode lama masih berjalan sampai versi baru siap.
2. Gabungkan pull request ke `main`. Railway memasang backend baru sendiri setelah tes lolos.
3. Untuk frontend, jalankan `npm run deploy` dari `main` yang terbaru.

**Kalau versi baru bermasalah:** di Railway buka **Deployments**, lalu pilih **Rollback** dari menu titik tiga pada versi sebelumnya. Di Cloudflare buka **Deployments** milik worker, lalu kembalikan versi sebelumnya.

## Cadangan database

Neon gratis hanya bisa mundur sampai 6 jam ke belakang. Karena itu, buat cadangan sendiri minimal seminggu sekali dan sebelum setiap migrasi. Pasang PostgreSQL command line tools dengan versi yang sama atau lebih baru dari database, lalu:

```
$url = Read-Host "Alamat produksi TANPA pooling"
pg_dump -Fc -d $url -f "kosduls-$(Get-Date -Format yyyy-MM-dd).dump"
```

Simpan hasilnya di tempat privat, karena isinya data penyewa. Repo ini publik, jadi jangan di-commit. File `.dump` sudah masuk `.gitignore`.

Coba pulihkan ke database Neon yang kosong sesekali. Cadangan yang belum pernah dicoba belum tentu bisa dipakai:

```
pg_restore --no-owner -d $url_database_kosong "kosduls-2027-01-05.dump"
```

## Kalau ada masalah

| Gejala | Yang dicek |
|---|---|
| "Server sedang dinyalakan" | Normal di paket gratis, setelah beberapa menit tanpa pengunjung |
| Railway menulis "Railpack failed to prepare the build" | Root Directory belum tersimpan |
| Semua data gagal dimuat sejak akhir Januari 2027 | Masa percobaan Railway habis, lihat bagian terakhir |
| Semua data gagal dimuat, API menjawab `direct_access` | `PROXY_SECRET` di worker dan Railway berbeda |
| Tidak bisa masuk, API menjawab `cross_site_request` | `PUBLIC_ORIGIN` di Railway tidak sama dengan alamat website |
| Railway gagal menyala | Buka **Deploy Logs**. Pengaturan yang kurang disebutkan namanya |
| Pemilik lupa password | `go run ./cmd/user reset-password` dengan alamat database produksi |

## Batas paket gratis

- **Railway:** masa percobaan 30 hari dengan kredit $5, mulai 30 Desember 2026. Setelah itu server berhenti sampai kita memilih paket Free dan deploy ulang. Paket Free memberi kredit $5 per bulan, tapi servernya tidur saat sepi dan region-nya ditentukan Railway. Kalau region-nya jauh dari Singapore, website jadi lebih lambat. Kalau penyewa sudah bergantung pada website ini, pindah ke paket berbayar.
- **Neon:** database juga tidur setelah 5 menit, tapi bangunnya cepat.
- **workers.dev:** cocok untuk mulai. Kalau nanti membeli domain, pasang di worker, lalu ganti `PUBLIC_ORIGIN` di Railway.
