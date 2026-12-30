# Kontrak API Kosduls

Alamat dasar: `/api/v1`.

## Aturan umum

- Isi permintaan dan jawaban berupa JSON, kecuali unggahan file (`multipart/form-data`) dan unduhan.
- Berhasil: `{"data": ...}`. Daftar berhalaman menambahkan `"meta": {"page": 1, "per_page": 12, "total": 40}`.
- Gagal: `{"error": {"code": "invalid_input", "message": "...", "fields": {"phone": "Wajib diisi"}}}`. `fields` hanya ada untuk kesalahan isian.
- Uang: bilangan bulat rupiah. Tanggal: `YYYY-MM-DD`. Waktu: RFC 3339.
- Login memakai cookie `httpOnly`. Frontend tidak pernah memegang token.

| Status | Arti |
|---|---|
| 401 | Belum login |
| 403 | Login, tapi tidak berhak. `direct_access`: di produksi, API dibuka tanpa lewat alamat website |
| 404 | Tidak ada, atau bukan milik penyewa ini |
| 409 | Bentrok, misalnya unit sudah terisi |
| 422 | Isian salah |
| 429 | Terlalu banyak percobaan |

Nilai tetap:

- Tipe properti: `kos`, `kontrakan`. Penghuni: `putra`, `putri`, `campur`.
- Status unit (dihitung): `tersedia`, `terisi`, `perbaikan`.
- Permintaan: `baru`, `diproses`, `diterima`, `ditolak`. Tipe: `survei`, `booking`.
- Status tagihan (dihitung): `belum_bayar`, `sebagian`, `menunggu`, `telat`, `lunas`, `dibatalkan`.
- Pembayaran: `menunggu`, `diterima`, `ditolak`. Metode: `transfer`, `tunai`.
- Keluhan: `baru`, `dikerjakan`, `selesai`.

## Umum

| Endpoint | Jawaban `data` |
|---|---|
| `GET /health` | `{"status": "ok"}`, tanpa menyentuh database |
| `GET /health/ready` | `{"status": "ok"}`, atau 503 kalau database mati |
| `GET /facilities` | `[{"id": 1, "slug": "ac", "name": "AC"}]` |

## Katalog

| Endpoint | Keterangan |
|---|---|
| `GET /units` | Filter: `q`, `type`, `policy`, `min_price`, `max_price`, `facilities=ac,wifi`, `available=true`. Urutan: `sort=price_asc`, `price_desc`, `newest`. Halaman: `page`, `per_page` (paling banyak 50) |
| `GET /units/{slug}` | Detail unit dan propertinya |

Satu unit di daftar:

```json
{
  "slug": "kos-melati-kamar-1",
  "name": "Kamar 1",
  "category": "Bangunan luar",
  "monthly_price": 900000,
  "size_m2": 12,
  "status": "tersedia",
  "cover_url": null,
  "facilities": [{"slug": "ac", "name": "AC"}],
  "property": {
    "slug": "kos-melati", "name": "Kos Melati", "type": "kos", "occupant_policy": "putri",
    "city": "Tasikmalaya", "latitude": -7.33, "longitude": 108.22
  }
}
```

Detail menambahkan `description`, `photos: [{"url", "alt_text"}]`, serta `address`, `description`, dan `rules` di dalam `property`. `size_m2`, `latitude`, dan `longitude` bisa `null`.

`facilities` berarti unit harus punya semua fasilitas yang disebut. `cover_url` bisa `null`. Kalau unit belum punya foto, dipakai foto propertinya.

## Akun dan sesi

| Endpoint | Keterangan |
|---|---|
| `POST /auth/login` | `{"email", "password"}`. Menjawab data akun dan memasang cookie sesi 7 hari |
| `POST /auth/logout` | 204, juga kalau belum login |
| `GET /auth/me` | `{"id", "name", "email", "role", "must_change_password"}`. `role`: `owner` atau `tenant` |
| `PUT /auth/password` | `{"current_password", "new_password"}`. Menjawab data akun. Semua perangkat lain ikut keluar |

Kode error:

| Status | `code` | Arti |
|---|---|---|
| 401 | `invalid_credentials` | Email atau password salah |
| 401 | `not_logged_in` | Belum login atau sesi berakhir |
| 403 | `forbidden` | Peran akun tidak sesuai |
| 403 | `password_change_required` | Password awal belum diganti |
| 403 | `cross_site_request` | Permintaan dikirim dari website lain |
| 429 | `too_many_attempts` | Terlalu banyak percobaan, tunggu 15 menit |

## Properti, unit, dan foto

Semua endpoint `/admin` hanya untuk akun `owner`.

| Endpoint | Keterangan |
|---|---|
| `GET /admin/properties` | Ringkasan: jumlah unit, jumlah terisi, foto sampul |
| `POST /admin/properties` | 201, `{"id"}` |
| `GET /admin/properties/{id}` | Data lengkap beserta `units` dan `photos` |
| `PUT /admin/properties/{id}` | Mengganti semua isian. `slug` tidak berubah |
| `DELETE /admin/properties/{id}` | 204. 409 `property_in_use` kalau masih punya unit |
| `POST /admin/properties/{id}/units` | 201, `{"id"}` |
| `GET /admin/units` | Semua unit beserta `occupant`: penyewa, harga sewa, `next_due`, dan `arrears`. `status` bisa `gratis` untuk unit yang ditempati tanpa bayar |
| `PUT /admin/units/{id}` | Mengganti semua isian |
| `DELETE /admin/units/{id}` | 204. 409 `unit_in_use` kalau punya riwayat sewa atau permintaan |
| `POST /admin/properties/{id}/photos`, `POST /admin/units/{id}/photos` | `multipart/form-data`, kolom `photo`. JPG, PNG, atau WebP, paling besar 10 MB. Paling banyak 10 foto. 201, `{"id", "url"}` |
| `PUT /admin/photos/{id}` | Mengganti gambarnya dengan aturan file yang sama. Urutannya tetap. `{"id", "url"}` |
| `POST /admin/photos/{id}/cover` | 204. Menjadikan foto sampul |
| `DELETE /admin/photos/{id}` | 204 |

Isian properti:

```json
{
  "type": "kos", "name": "Kos Melati", "description": "", "occupant_policy": "putri",
  "address": "Jl. Melati 1", "city": "Tasikmalaya", "latitude": -7.33, "longitude": 108.22,
  "rules": ["Tamu lapor pemilik"], "is_published": true
}
```

Isian unit:

```json
{
  "name": "Kamar 1", "category": "Bangunan luar", "description": "", "monthly_price": 900000, "size_m2": 12,
  "under_maintenance": false, "facilities": ["ac", "wifi"]
}
```

`latitude` dan `longitude` boleh `null`, asal dua-duanya. Kesalahannya dilaporkan di `fields.location`. `size_m2` boleh `null`. `category` adalah jenis unit yang ditulis bebas, boleh kosong.

## Pengaturan, permintaan, dan penyewa

Publik:

| Endpoint | Keterangan |
|---|---|
| `GET /site` | `{"whatsapp", "images": {"utama", "kos", "kontrakan"}}`. `whatsapp` kosong kalau belum diisi. Alamat gambar `null` kalau masih memakai ilustrasi bawaan |
| `POST /inquiries` | `{"unit_slug", "type", "name", "phone", "preferred_date", "message"}`. 409 `unit_unavailable` atau `already_requested`. 429 setelah 5 kiriman per jam dari satu jaringan |

Pemilik:

| Endpoint | Keterangan |
|---|---|
| `GET, PUT /admin/settings` | `{"whatsapp", "default_due_day", "default_deposit", "invoice_lead_days", "bank_name", "bank_account_number", "bank_account_name"}`. `default_due_day` `null` berarti ikut tanggal masuk. Tagihan muncul `invoice_lead_days` (0 sampai 28) hari sebelum jatuh tempo. Ketiga isian bank harus diisi semua atau dikosongkan semua |
| `PUT /admin/site-images/{slot}` | `multipart/form-data`, kolom `photo`. `slot`: `utama` (rasio 4:5), `kos`, atau `kontrakan` (8:5). 204 |
| `DELETE /admin/site-images/{slot}` | 204. Kembali ke ilustrasi bawaan |
| `GET /admin/inquiries` | Filter `status`, `page`. 20 per halaman |
| `PATCH /admin/inquiries/{id}` | `{"status", "owner_note"}` |
| `GET /admin/available-units` | Hunian yang bisa disewakan sekarang |
| `GET /admin/tenants` | `living_in` berisi hunian yang sedang ditempati |
| `POST /admin/tenants` | `{"name", "email", "phone"}`. Email dan nomor boleh kosong. 201, `{"id", "temporary_password"}`. Password hanya dikirim sekali, dan `null` kalau tanpa email |
| `GET /admin/tenants/{id}` | Data penyewa dan semua `leases` |
| `PUT /admin/tenants/{id}` | `{"name", "email", "phone", "is_active"}`. Mengosongkan email mencabut akunnya |
| `POST /admin/tenants/{id}/reset-password` | `{"temporary_password"}`. Semua perangkat penyewa ikut keluar. 409 `no_account` kalau tanpa email |
| `POST /admin/leases` | `{"tenant_id", "unit_id", "start_date", "billing_start", "monthly_rent", "deposit", "due_day"}`. 409 `unit_occupied` atau `lease_not_possible` |
| `PUT /admin/leases/{id}` | `{"monthly_rent", "deposit", "due_day"}`, hanya untuk sewa yang berjalan |
| `POST /admin/leases/{id}/end` | `{"end_date"}`, paling akhir hari ini |

Nomor telepon boleh ditulis `0812...`, `+62 812...`, atau `62812...`. API selalu menjawab dalam bentuk `62812...`. "Hari ini" selalu dihitung dalam WIB.

`monthly_rent` 0 berarti penghuni gratis yang tidak pernah ditagih. `due_day` 1 sampai 31, dan bulan yang lebih pendek memakai hari terakhirnya. `billing_start` (`YYYY-MM`) menentukan bulan pertama yang ditagih. Kalau kosong, dipakai bulan ini, atau bulan masuk kalau penyewa baru masuk nanti.

## Tagihan dan pembayaran

Tagihan sewa dibuat otomatis saat data tagihan dibuka. `description` kosong berarti tagihan sewa bulanan. Selain itu, tagihan tambahan dari pemilik. `period` berbentuk `YYYY-MM`.

Satu tagihan bisa dibayar beberapa kali. `paid` adalah jumlah yang sudah diterima, dan `remaining` sisanya. Setiap tagihan membawa riwayat `payments`, terbaru dulu.

Pemilik:

| Endpoint | Keterangan |
|---|---|
| `GET /admin/invoices` | Filter `status`, `period`, `type=kos`, `q` (penyewa, unit, atau keterangan), `page`. `status=sebagian` juga memuat tagihan telat yang sudah dibayar sebagian |
| `POST /admin/invoices` | `{"lease_id", "description", "amount", "due_date"}`. 201, `{"id"}` |
| `PUT /admin/invoices/{id}` | `{"amount", "due_date"}`. `amount` tidak boleh kurang dari yang sudah dibayar |
| `POST /admin/invoices/{id}/cancel`, `.../restore` | 204. Tagihan yang sudah dibayar sebagian tidak bisa dibatalkan |
| `POST /admin/invoices/{id}/payments` | `{"method", "amount", "paid_on", "note"}`. Langsung diterima dan kwitansinya terbit. 201, `{"id"}` |
| `GET /admin/payments` | Filter `status`, `type`, `page` |
| `POST /admin/payments/{id}/accept` | `{"amount", "note"}`, keduanya boleh kosong. `amount` mengoreksi jumlah kalau uang yang masuk berbeda. 204 |
| `POST /admin/payments/{id}/reject` | `{"reason"}` wajib. Berlaku juga untuk pembayaran yang telanjur diterima |

Penyewa:

| Endpoint | Keterangan |
|---|---|
| `GET /tenant/invoices` | Tagihan sendiri beserta `payments`, terbaru dulu |
| `GET /tenant/payment-info` | `{"bank_name", "bank_account_number", "bank_account_name", "whatsapp"}` |
| `POST /tenant/invoices/{id}/payments` | `multipart/form-data`: `proof`, `paid_on`, `amount`. 201, `{"id"}` |

Pemilik, dan penyewa untuk pembayarannya sendiri:

| Endpoint | Keterangan |
|---|---|
| `GET /payments/{id}/proof` | Gambar JPG |
| `GET /payments/{id}/receipt` | Kwitansi PDF. 409 `receipt_unavailable` kalau belum diterima |

Kode 409 untuk tagihan: `invoice_paid`, `invoice_partly_paid`, `payment_pending`, `invoice_cancelled`, `already_reviewed`.

## Ringkasan, pengeluaran, dan laporan

Semuanya untuk pemilik. Pemasukan dan pengeluaran dihitung di tanggal uangnya diterima atau dikeluarkan. Tagihan dan sisanya dihitung di tanggal jatuh tempo.

| Endpoint | Keterangan |
|---|---|
| `GET /admin/summary` | Jumlah hunian dan yang terisi, tagihan telat, bukti dan permintaan yang menunggu, serta `months` untuk enam bulan terakhir |
| `GET /admin/expenses` | Filter `month=2027-01`, `type` (`kos`, `kontrakan`, atau `umum`), `page`. `meta.total_amount` berisi jumlah semua halaman |
| `POST /admin/expenses` | `{"property_id", "category", "description", "amount", "spent_on"}`. `property_id` `null` berarti pengeluaran umum |
| `PUT, DELETE /admin/expenses/{id}` | 204 |
| `GET /admin/reports` | `from=2027-01-01&to=2027-12-31`, paling lama 60 bulan. Bisa ditambah `type` dan `property_id`. Menjawab `{"months", "units"}` |
| `GET /admin/reports/export` | Parameter sama, ditambah `split=1` untuk memisahkan kontrakan dan kos. File Excel berisi ringkasan, rincian per unit, tagihan, pemasukan, pengeluaran, dan data unit |
| `GET /admin/activity` | Siapa mengubah apa. 20 per halaman |

Satu bulan di laporan:

```json
{
  "month": "2027-01",
  "kos": {"billed": 1500000, "income": 1000000, "remaining": 500000, "expenses": 150000},
  "kontrakan": {"billed": 600000, "income": 600000, "remaining": 0, "expenses": 0},
  "umum": {"billed": 0, "income": 0, "remaining": 0, "expenses": 300000}
}
```

`umum` berisi pengeluaran yang tidak terkait properti mana pun, dan tidak ikut kalau laporannya disaring.

## Hunian dan keluhan penyewa

| Endpoint | Keterangan |
|---|---|
| `GET /tenant/leases` | Sewa sendiri yang sedang berjalan, beserta alamat dan peraturannya. Bisa lebih dari satu |
| `GET /tenant/complaints` | 100 keluhan terakhir milik sendiri |
| `POST /tenant/complaints` | `multipart/form-data`: `lease_id`, `title`, `description`, dan `photo` yang boleh kosong. 201, `{"id"}`. 409 `too_many_open` kalau sudah ada 10 yang belum selesai |
| `GET /admin/complaints` | Pemilik. Filter `status`, `page`. 20 per halaman |
| `PATCH /admin/complaints/{id}` | Pemilik. `{"status", "owner_note"}`. Status: `baru`, `dikerjakan`, `selesai` |
| `GET /complaints/{id}/photo` | Gambar JPG. Untuk pemilik, dan penyewa yang mengirimnya |
