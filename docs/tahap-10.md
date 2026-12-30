# Panduan commit tahap 10

Persiapan rilis. Tidak ada migrasi baru. Jalankan perintah git dari folder utama repo. Langkah memasang websitenya ada di [rilis.md](rilis.md), dan dikerjakan setelah kedua pull request digabung.

## 1. Backend (Farel)

**Commit 1.** Baca `docs/rilis.md`

```
git add docs/rilis.md docs/tahap-10.md README.md .gitignore
git commit -m "docs: tambah panduan rilis dan cadangan database"
```

**Commit 2.** Dites otomatis di GitHub Actions

```
git add backend/Dockerfile backend/.dockerignore .github/workflows/backend.yml
git commit -m "build(backend): tambah image Docker dan tesnya di CI"
```

**Commit 3.** Tes dari folder `backend`: `go test ./...`

```
git add backend/internal/server/middleware.go
git commit -m "chore(backend): jangan catat pemeriksaan kesehatan yang berhasil"
```

**Commit 4.** Pastikan tidak ada nilai rahasia di `render.yaml`

```
git add render.yaml backend/.env.example
git commit -m "build: tambah pengaturan server Render"
git push -u origin tahap-10-backend
```

## 2. Frontend (Ardhi)

**Commit 1.** Tes dari folder `frontend`: `npm test`

```
git add frontend/worker
git commit -m "feat(frontend): kenali server yang sedang dinyalakan"
```

**Commit 2.** Tes: `npm test`

```
git add frontend/src
git commit -m "feat(frontend): beri tahu pengunjung saat server dinyalakan"
```

**Commit 3.** Tes: `npm run build`

```
git add frontend/wrangler.jsonc frontend/package.json
git commit -m "build(frontend): atur alamat backend untuk rilis"
```

**Commit 4.** Baca ulang sebagai orang yang belum pernah melihat websitenya

```
git add docs/panduan-pemilik.md
git commit -m "docs: tambah panduan untuk pemilik kos"
git push -u origin tahap-10-frontend
```

## Yang dicek saat review

- [ ] Backend: `.env` ada di `.dockerignore`, dan semua nilai rahasia di `render.yaml` memakai `sync: false`
- [ ] Backend: di GitHub Actions, tes `test` dan `image` hijau
- [ ] Frontend: pesan server dinyalakan tidak muncul saat server sudah menyala
- [ ] Panduan pemilik mudah dipahami

## Pertanyaan latihan wawancara

1. Kenapa Dockerfile dibagi menjadi dua tahap?
2. Kenapa database produksi dipisah dari database percobaan?
3. Apa itu cold start, dan bagaimana website ini menanganinya?

## Pindah ke Railway

Render ternyata meminta kartu untuk membuat server, jadi backend dipasang di Railway. Dockerfile dan kodenya tidak berubah. Yang diganti hanya alamat backend dan dokumennya, dan `render.yaml` dihapus.

**Farel:**

```
git rm render.yaml
git add docs/rilis.md docs/tahap-10.md README.md
git commit -m "docs: pindahkan panduan rilis dari Render ke Railway"
git push -u origin railway-docs
```

**Ardhi:**

```
git add frontend/wrangler.jsonc
git commit -m "build(frontend): arahkan API ke backend di Railway"
git add frontend/src frontend/worker docs/panduan-pemilik.md
git commit -m "fix(frontend): sesuaikan pesan server yang sedang dinyalakan"
git push -u origin railway-frontend
```
