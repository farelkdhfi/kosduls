# Deployment dan operasional

| Bagian | Tempat | Alamat |
|---|---|---|
| Website | Cloudflare Workers | https://kosduls.sewakos.workers.dev |
| Backend | Railway, Singapore | https://kosduls-api-production.up.railway.app |
| Database | Neon, Singapore | Project produksi terpisah dari database development |
| Foto | Cloudinary | |

Password, alamat database, dan `PROXY_SECRET` hanya disimpan di pengelola password dan di pengaturan masing-masing layanan, tidak pernah di repo.

## Pemasangan awal

### 1. Database produksi

1. Di Neon, buat project baru `kosduls-produksi` di region Singapore. Database development berisi data contoh, jadi tidak dipakai bersama.
2. Klik **Connect** dan salin dua alamat: dengan **Connection pooling** menyala, dan dengan pooling mati.
3. Dari PowerShell baru di folder `backend`:

```
$env:MIGRATION_DATABASE_URL = Read-Host "Alamat TANPA pooling"
$env:DATABASE_URL = Read-Host "Alamat DENGAN pooling"
go run ./cmd/migrate up
go run ./cmd/user create-owner
```

4. Tutup jendela PowerShell itu setelah selesai, karena semua perintah di dalamnya masih mengarah ke database produksi.

`cmd/seed` hanya untuk development, karena mengisi data contoh.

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

1. Masuk ke Railway dengan GitHub, klik **New Project > Deploy from GitHub repo**, lalu pilih `kosduls`. Deploy pertama gagal sampai pengaturan di bawah ini diisi.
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
- [ ] Alur sewa, tagihan, bukti bayar, kwitansi, dan keluhan sudah dicoba dari HP

## Merilis versi baru

1. Kalau ada migrasi baru, jalankan dulu ke database produksi seperti di pemasangan awal. Migrasi harus tetap cocok dengan kode versi lama, karena kode lama masih berjalan sampai versi baru siap.
2. Gabungkan pull request ke `main`. Railway memasang backend baru sendiri setelah tes lolos.
3. Untuk frontend, jalankan `npm run deploy` dari `main` yang terbaru.

**Kalau versi baru bermasalah:** di Railway buka **Deployments**, lalu pilih **Rollback** dari menu titik tiga pada versi sebelumnya. Di Cloudflare buka **Deployments** milik worker, lalu kembalikan versi sebelumnya.

## Cadangan database

Riwayat pemulihan Neon terbatas 6 jam di paket gratis, jadi cadangan dibuat minimal seminggu sekali dan sebelum setiap migrasi. Pasang PostgreSQL command line tools dengan versi yang sama atau lebih baru dari database, lalu:

```
$url = Read-Host "Alamat produksi TANPA pooling"
pg_dump -Fc -d $url -f "kosduls-$(Get-Date -Format yyyy-MM-dd).dump"
```

Hasilnya berisi data penyewa, jadi disimpan di tempat privat. File `.dump` sudah masuk `.gitignore`. Pemulihannya diuji berkala ke database kosong:

```
pg_restore --no-owner -d $url_database_kosong "kosduls-2027-01-05.dump"
```

## Penanganan masalah

| Gejala | Yang dicek |
|---|---|
| "Server sedang dinyalakan" | Server gratis tidur saat tidak ada pengunjung, lalu menyala lagi saat dibuka |
| Railway menulis "Railpack failed to prepare the build" | Root Directory belum tersimpan |
| Semua data gagal dimuat, API menjawab `direct_access` | `PROXY_SECRET` di worker dan Railway berbeda |
| Tidak bisa masuk, API menjawab `cross_site_request` | `PUBLIC_ORIGIN` di Railway tidak sama dengan alamat website |
| Railway gagal menyala | Buka **Deploy Logs**. Pengaturan yang kurang disebutkan namanya |
| Pemilik lupa password | `go run ./cmd/user reset-password` dengan alamat database produksi |

## Kapasitas layanan

- **Railway:** di paket Free, server tidur saat sepi dan region ditentukan Railway. Paket berbayar menjaga server tetap menyala di Singapore.
- **Neon:** compute berhenti setelah 5 menit tanpa permintaan, dan menyala lagi otomatis.
- **Domain:** untuk memakai domain sendiri, pasang di worker, lalu sesuaikan `PUBLIC_ORIGIN` di Railway.
