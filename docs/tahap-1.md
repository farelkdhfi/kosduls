# Panduan commit tahap 1

Jalankan perintah git dari folder utama `kosduls`. Commit setelah kode dibaca dan dites.

## 0. Repo dibuat (Farel)

Buat repo kosong `kosduls` di GitHub, undang teman sebagai collaborator, lalu:

```
git init -b main
git add README.md .gitignore .gitattributes docs
git commit -m "docs: tambah README dan kontrak API"
git remote add origin https://github.com/NAMA-AKUN/kosduls.git
git push -u origin main
```

## 1. Backend (Farel)

```
git switch -c tahap-1-backend
```

**Commit 1.** Tes: `go test ./internal/config`

```
git add backend/go.mod backend/go.sum backend/.gitignore backend/.env.example backend/internal/config
git commit -m "feat(backend): baca konfigurasi dari environment"
```

**Commit 2.** Tes: `go run ./cmd/migrate up`, lalu `go run ./cmd/migrate status`

```
git add backend/internal/database backend/cmd/migrate
git commit -m "feat(backend): tambah skema database dan perintah migrasi"
```

**Commit 3.** Tes: `go build ./...`

```
git add backend/sqlc.yaml backend/queries backend/internal/db
git commit -m "feat(backend): tambah query fasilitas dengan sqlc"
```

**Commit 4.** Tes: `go test ./...`, lalu `go run ./cmd/api` dan buka `/api/v1/facilities`

```
git add backend/internal/server backend/cmd/api
git commit -m "feat(backend): tambah server Gin dan health check"
```

**Commit 5.** Tes: lihat tab Actions setelah push

```
git add .github/workflows/backend.yml
git commit -m "ci(backend): jalankan tes di GitHub Actions"
git push -u origin tahap-1-backend
```

Buka pull request, minta teman mereview, lalu merge.

## 2. Frontend (teman)

Clone repo, lalu salin folder `frontend` dan file `.github/workflows/frontend.yml` ke dalamnya. Jalankan `npm install` di folder `frontend`.

```
git switch -c tahap-1-frontend
```

**Commit 1.** Tes: `npm test`

```
git add frontend/package.json frontend/package-lock.json frontend/tsconfig.json frontend/tsconfig.app.json frontend/tsconfig.node.json frontend/tsconfig.worker.json frontend/vite.config.ts frontend/.oxlintrc.json frontend/.gitignore frontend/worker frontend/wrangler.jsonc frontend/src/lib/api.ts frontend/src/lib/api.test.ts
git commit -m "feat(frontend): siapkan Vite, klien API, dan worker Cloudflare"
```

**Commit 2.** Tes: `npm run typecheck`

```
git add frontend/public frontend/src/styles frontend/src/components frontend/src/lib/faq.ts
git commit -m "feat(frontend): tambah gaya dasar dan komponen Kosduls"
```

**Commit 3.** Tes: `npm run typecheck`

```
git add frontend/src/layouts frontend/src/lib/navigation.ts
git commit -m "feat(frontend): tambah kerangka halaman publik dan akun"
```

**Commit 4.** Tes: `npm test`, lalu `npm run dev` dan coba semua menu di ukuran HP

```
git add frontend/index.html frontend/src
git commit -m "feat(frontend): tambah beranda, tanya jawab, dan routing"
```

**Commit 5.** Tes: lihat tab Actions setelah push

```
git add .github/workflows/frontend.yml
git commit -m "ci(frontend): jalankan tes dan build di GitHub Actions"
git push -u origin tahap-1-frontend
```

## Yang dicek saat review

Backend:

- [ ] File `.env` tidak ikut ter-commit
- [ ] `go run ./cmd/migrate up` lalu `down` berhasil di database percobaan
- [ ] `/health` tetap 200 saat database mati, `/health/ready` menjadi 503
- [ ] Pesan error tidak membocorkan detail database

Frontend:

- [ ] Beranda rapi di lebar 390 px dan di laptop
- [ ] Semua menu bisa dibuka, termasuk hanya dengan tombol Tab dan Enter
- [ ] Alamat yang salah menampilkan "Halaman tidak ditemukan"

## Cara kerjanya

1. `cmd/api` membaca konfigurasi, membuka kumpulan koneksi database, lalu menyalakan server. Saat dimatikan, permintaan yang sedang berjalan diselesaikan dulu.
2. Setiap permintaan melewati middleware: diberi ID dan dicatat, dijaga dari panic, lalu dibatasi ukurannya. Setelah itu baru sampai ke handler.
3. Query SQL ditulis tangan di `queries/`. sqlc mengubahnya menjadi fungsi Go, jadi kesalahan nama kolom ketahuan sebelum aplikasi jalan.
4. Browser hanya mengenal satu domain. `/api/*` diteruskan ke Go oleh Vite saat development dan oleh worker saat produksi.

## Pertanyaan latihan wawancara

1. Kenapa status "terisi" tidak disimpan sebagai kolom di tabel `units`?
2. Dua admin memasukkan penyewa ke kamar yang sama pada detik yang sama. Apa yang mencegah keduanya berhasil?
3. Kenapa `/health` dan `/health/ready` dipisah, dan apa hubungannya dengan Neon yang bisa tidur?
