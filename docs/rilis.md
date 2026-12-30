# Panduan rilis

| Bagian | Tempat | Alamat |
|---|---|---|
| Website | Cloudflare Workers | `https://kosduls.<subdomain>.workers.dev` |
| Backend | Render, Singapore | `https://kosduls-api.onrender.com` |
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

1. Di Render, klik **New > Blueprint**, lalu hubungkan repo `kosduls`. Pengaturannya dibaca dari `render.yaml`.
2. Isi nilai yang diminta:

| Nama | Isi |
|---|---|
| `DATABASE_URL` | Alamat produksi dengan pooling |
| `PUBLIC_ORIGIN` | Alamat website dari langkah 2, tanpa garis miring di akhir |
| `PROXY_SECRET` | Kunci yang sama persis dengan di worker |
| `CLOUDINARY_*` | Tiga nilai dari dashboard Cloudinary |

3. Klik **Deploy Blueprint** dan tunggu statusnya **Live**.
4. Cocokkan alamat servernya dengan `BACKEND_URL` di `frontend/wrangler.jsonc`. Kalau berbeda, ubah file itu lewat pull request, lalu jalankan `npm run deploy` lagi.

### 4. Pemeriksaan

- [ ] `https://kosduls-api.onrender.com/api/v1/health` menjawab `ok`
- [ ] `https://kosduls-api.onrender.com/api/v1/units` menjawab `direct_access`. Artinya API tidak bisa dipakai tanpa lewat website
- [ ] Beranda dan halaman cari tampil tanpa pesan error
- [ ] Pemilik bisa masuk dan mengunggah foto kamar
- [ ] Daftar percobaan dari HP di `docs/tahap-9.md`

## Memperbarui website

1. Kalau ada migrasi baru, jalankan dulu ke database produksi seperti di rilis pertama. Migrasi harus tetap cocok dengan kode versi lama, karena kode lama masih berjalan sampai versi baru siap.
2. Gabungkan pull request ke `main`. Render memasang backend baru sendiri setelah tes lolos.
3. Untuk frontend, jalankan `npm run deploy` dari `main` yang terbaru.

**Kalau versi baru bermasalah:** di Render buka **Events** lalu pilih **Rollback** pada versi sebelumnya. Di Cloudflare buka **Deployments** milik worker, lalu kembalikan versi sebelumnya.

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
| "Server sedang dinyalakan" sekitar satu menit | Normal di paket gratis, setelah 15 menit tanpa pengunjung |
| Semua data gagal dimuat, API menjawab `direct_access` | `PROXY_SECRET` di worker dan Render berbeda |
| Tidak bisa masuk, API menjawab `cross_site_request` | `PUBLIC_ORIGIN` di Render tidak sama dengan alamat website |
| Render gagal menyala | Buka **Logs**. Pengaturan yang kurang disebutkan namanya |
| Pemilik lupa password | `go run ./cmd/user reset-password` dengan alamat database produksi |

## Batas paket gratis

- **Render:** server tidur setelah 15 menit tanpa pengunjung. Render tidak menyarankan paket ini untuk website yang dipakai sungguhan, jadi pindah ke paket berbayar kalau penyewa sudah bergantung padanya. Jangan memakai ping otomatis supaya server tetap menyala, karena Render menganggapnya penyalahgunaan.
- **Neon:** database juga tidur setelah 5 menit, tapi bangunnya cepat.
- **workers.dev:** cocok untuk mulai. Kalau nanti membeli domain, pasang di worker, lalu ganti `PUBLIC_ORIGIN` di Render.
