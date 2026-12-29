# Panduan commit tahap 3

Login dan keamanan: akun, sesi, batas percobaan, ganti password, dan halaman yang terkunci. Jalankan perintah git dari folder utama repo. Commit setelah kode dibaca dan dites.

## 1. Backend (Farel)

**Commit 1.** Baca bagian tahap 3 di `docs/api.md`

```
git add docs README.md
git commit -m "docs: tambah kontrak login dan cara membuat akun"
```

**Commit 2.** Tes dari folder `backend`: `go test ./internal/auth`

```
git add backend/go.mod backend/go.sum backend/internal/auth
git commit -m "feat(backend): tambah hash password dan token sesi"
```

**Commit 3.** Tes dari folder `backend`: `go run ./cmd/migrate up`

```
git add backend/internal/database backend/queries backend/internal/db
git commit -m "feat(backend): tambah query akun, sesi, dan percobaan login"
```

**Commit 4.** Tes dari folder `backend`: `go test ./...`

```
git add backend/internal/config backend/internal/server backend/cmd/api backend/.env.example
git commit -m "feat(backend): tambah login, ganti password, dan pembatasan akses"
```

**Commit 5.** Tes dari folder `backend`: `go run ./cmd/user create-owner`

```
git add backend/cmd/user
git commit -m "feat(backend): tambah perintah untuk mengelola akun"
git push -u origin tahap-3-backend
```

## 2. Frontend (Ardhi)

**Commit 1.** Tes dari folder `frontend`: `npm test`

```
git add frontend/worker
git commit -m "feat(frontend): teruskan alamat IP pengunjung lewat worker"
```

**Commit 2.** Tes: `npm run typecheck`

```
git add frontend/src/lib frontend/src/components frontend/src/styles
git commit -m "feat(frontend): tambah data akun, komponen formulir, dan penjaga halaman"
```

**Commit 3.** Tes: `npm run typecheck`

```
git add frontend/src/pages/LoginPage.tsx frontend/src/pages/AccountPage.tsx
git commit -m "feat(frontend): tambah halaman masuk dan ganti password"
```

**Commit 4.** Tes: `npm run typecheck`

```
git add frontend/src/layouts
git commit -m "feat(frontend): tampilkan akun dan tombol keluar di menu"
```

**Commit 5.** Tes: `npm test`, lalu `npm run dev`

```
git add frontend/src
git commit -m "feat(frontend): kunci halaman pemilik dan penyewa"
git push -u origin tahap-3-frontend
```

## Yang dicek saat review

Backend:

- [ ] Password salah 6 kali berturut-turut: percobaan ke-6 dijawab 429
- [ ] Email yang tidak terdaftar dan password yang salah mendapat pesan yang sama
- [ ] Kolom `password_hash` di Neon berisi `$argon2id$...`, bukan password asli
- [ ] Tidak ada password asli di log terminal

Frontend:

- [ ] Buka `/admin/tagihan` tanpa login: diarahkan ke halaman masuk, lalu kembali ke Tagihan setelah login
- [ ] Akun penyewa yang membuka `/admin` diarahkan ke halamannya sendiri
- [ ] Akun penyewa baru diminta mengganti password sebelum membuka halaman lain
- [ ] Setelah keluar, tombol kembali di browser tidak menampilkan halaman admin

## Cara kerjanya

1. Password di-hash dengan Argon2id, yang sengaja lambat dan boros memori supaya mahal ditebak kalau database bocor.
2. Saat login, server membuat token acak. Browser menyimpan tokennya di cookie `httpOnly` yang tidak bisa dibaca JavaScript. Database hanya menyimpan hash token.
3. `requireLogin` mencari akun lewat token itu di setiap permintaan. `requireRole` lalu memeriksa perannya, dan akan dipasang di endpoint admin mulai tahap 4.
4. Setiap percobaan login dicatat dulu, baru dihitung, lalu dihapus kalau berhasil. Percobaan yang datang bersamaan tetap ikut terhitung.
5. Permintaan pengubah data dari website lain ditolak dua kali: oleh `SameSite=Lax` di cookie, dan oleh pemeriksaan asal permintaan di server.
6. `RequireRole` di React hanya mengatur tampilan. Yang benar-benar menjaga data adalah backend.

## Pertanyaan latihan wawancara

1. Kenapa memakai sesi di database, bukan JWT? Apa kekurangannya?
2. Kenapa password memakai Argon2id, sedangkan token sesi cukup SHA-256?
3. Seseorang mengubah kode React di browsernya supaya bisa membuka `/admin`. Apa yang dia dapat?
