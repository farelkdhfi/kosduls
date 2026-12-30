# Kontrak API Kosduls

Alamat dasar: `/api/v1`. Backend dan frontend mengikuti dokumen ini. Kalau perlu berubah, ubah dokumennya dulu lewat pull request.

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
- Status tagihan (dihitung): `belum_bayar`, `menunggu`, `telat`, `lunas`, `dibatalkan`.
- Pembayaran: `menunggu`, `diterima`, `ditolak`. Metode: `transfer`, `tunai`.
- Keluhan: `baru`, `dikerjakan`, `selesai`.

## Tahap 1 (sudah ada)

| Endpoint | Jawaban `data` |
|---|---|
| `GET /health` | `{"status": "ok"}`, tanpa menyentuh database |
| `GET /health/ready` | `{"status": "ok"}`, atau 503 kalau database mati |
| `GET /facilities` | `[{"id": 1, "slug": "ac", "name": "AC"}]` |

## Tahap 2: katalog (sudah ada)

| Endpoint | Keterangan |
|---|---|
| `GET /units` | Filter: `q`, `type`, `policy`, `min_price`, `max_price`, `facilities=ac,wifi`, `available=true`. Urutan: `sort=price_asc`, `price_desc`, `newest`. Halaman: `page`, `per_page` (paling banyak 50) |
| `GET /units/{slug}` | Detail unit dan propertinya |

Satu unit di daftar:

```json
{
  "slug": "kos-melati-kamar-1",
  "name": "Kamar 1",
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

## Tahap 3: login (sudah ada)

| Endpoint | Keterangan |
|---|---|
| `POST /auth/login` | `{"email", "password"}`. Menjawab data akun dan memasang cookie sesi 7 hari |
| `POST /auth/logout` | 204, juga kalau belum login |
| `GET /auth/me` | `{"id", "name", "email", "role", "must_change_password"}`. `role`: `owner` atau `tenant` |
| `PUT /auth/password` | `{"current_password", "new_password"}`. Menjawab data akun. Semua perangkat lain ikut keluar |

Kode error yang perlu dibedakan frontend:

| Status | `code` | Arti |
|---|---|---|
| 401 | `invalid_credentials` | Email atau password salah |
| 401 | `not_logged_in` | Belum login atau sesi berakhir |
| 403 | `forbidden` | Peran akun tidak sesuai |
| 403 | `password_change_required` | Password awal belum diganti |
| 403 | `cross_site_request` | Permintaan dikirim dari website lain |
| 429 | `too_many_attempts` | Terlalu banyak percobaan, tunggu 15 menit |

## Tahap 4: properti dan foto (sudah ada)

Semua endpoint `/admin` hanya untuk akun `owner`.

| Endpoint | Keterangan |
|---|---|
| `GET /admin/properties` | Ringkasan: jumlah unit, jumlah terisi, foto sampul |
| `POST /admin/properties` | 201, `{"id"}` |
| `GET /admin/properties/{id}` | Data lengkap beserta `units` dan `photos` |
| `PUT /admin/properties/{id}` | Mengganti semua isian. `slug` tidak berubah |
| `DELETE /admin/properties/{id}` | 204. 409 `property_in_use` kalau masih punya unit |
| `POST /admin/properties/{id}/units` | 201, `{"id"}` |
| `PUT /admin/units/{id}` | Mengganti semua isian |
| `DELETE /admin/units/{id}` | 204. 409 `unit_in_use` kalau punya riwayat sewa atau permintaan |
| `POST /admin/properties/{id}/photos`, `POST /admin/units/{id}/photos` | `multipart/form-data`, kolom `photo`. JPG, PNG, atau WebP, paling besar 10 MB. Paling banyak 10 foto. 201, `{"id", "url"}` |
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
  "name": "Kamar 1", "description": "", "monthly_price": 900000, "size_m2": 12,
  "under_maintenance": false, "facilities": ["ac", "wifi"]
}
```

`latitude` dan `longitude` boleh `null`, asal dua-duanya. Kesalahannya dilaporkan di `fields.location`. `size_m2` boleh `null`.

## Tahap 5: pengaturan, permintaan, dan penyewa (sudah ada)

Publik:

| Endpoint | Keterangan |
|---|---|
| `GET /site` | `{"whatsapp"}`. Kosong kalau pemilik belum mengisinya |
| `POST /inquiries` | `{"unit_slug", "type", "name", "phone", "preferred_date", "message"}`. 409 `unit_unavailable` atau `already_requested`. 429 setelah 5 kiriman per jam dari satu jaringan |

Pemilik:

| Endpoint | Keterangan |
|---|---|
| `GET, PUT /admin/settings` | `{"whatsapp", "default_due_day", "default_deposit"}`. `default_due_day` `null` berarti ikut tanggal masuk |
| `GET /admin/inquiries` | Filter `status`, `page`. 20 per halaman |
| `PATCH /admin/inquiries/{id}` | `{"status", "owner_note"}` |
| `GET /admin/available-units` | Hunian yang bisa disewakan sekarang |
| `GET /admin/tenants` | `living_in` berisi hunian yang sedang ditempati |
| `POST /admin/tenants` | `{"name", "email", "phone"}`. 201, `{"id", "temporary_password"}`. Password hanya dikirim sekali |
| `GET /admin/tenants/{id}` | Data penyewa dan semua `leases` |
| `PUT /admin/tenants/{id}` | `{"name", "email", "phone", "is_active"}` |
| `POST /admin/tenants/{id}/reset-password` | `{"temporary_password"}`. Semua perangkat penyewa ikut keluar |
| `POST /admin/leases` | `{"tenant_id", "unit_id", "start_date", "monthly_rent", "deposit", "due_day"}`. 409 `unit_occupied` atau `lease_not_possible` |
| `PUT /admin/leases/{id}` | `{"monthly_rent", "deposit", "due_day"}`, hanya untuk sewa yang berjalan |
| `POST /admin/leases/{id}/end` | `{"end_date"}`, paling akhir hari ini |

Nomor telepon boleh ditulis `0812...`, `+62 812...`, atau `62812...`. API selalu menjawab dalam bentuk `62812...`. "Hari ini" selalu dihitung dalam WIB.

## Tahap 6: tagihan dan bukti bayar (sudah ada)

Tagihan dibuat otomatis saat daftar tagihan dibuka, jadi tidak ada endpoint untuk membuatnya. `period` berbentuk `YYYY-MM`.

Pemilik:

| Endpoint | Keterangan |
|---|---|
| `GET /admin/invoices` | Filter `status`, `period=2027-01`, `page`. `payment_id` terisi kalau ada pembayaran yang menunggu atau diterima |
| `PUT /admin/invoices/{id}` | `{"amount", "due_date"}`, hanya untuk tagihan ini |
| `POST /admin/invoices/{id}/cancel`, `.../restore` | 204. Batalkan atau aktifkan lagi |
| `POST /admin/invoices/{id}/cash-payments` | `{"paid_on"}`. Langsung lunas. 201, `{"id"}` |
| `GET /admin/payments` | Filter `status`, `page` |
| `POST /admin/payments/{id}/accept` | 204. Kwitansi terbit |
| `POST /admin/payments/{id}/reject` | `{"reason"}` wajib. Berlaku juga untuk pembayaran yang telanjur diterima |

Penyewa:

| Endpoint | Keterangan |
|---|---|
| `GET /tenant/invoices` | Tagihan sendiri beserta `payments`, terbaru dulu |
| `GET /tenant/payment-info` | `{"bank_name", "bank_account_number", "bank_account_name", "whatsapp"}` |
| `POST /tenant/invoices/{id}/payments` | `multipart/form-data`: `proof`, `paid_on`. 201, `{"id"}` |

Pemilik, dan penyewa untuk pembayarannya sendiri:

| Endpoint | Keterangan |
|---|---|
| `GET /payments/{id}/proof` | Gambar JPG |
| `GET /payments/{id}/receipt` | Kwitansi PDF. 409 `receipt_unavailable` kalau belum diterima |

Kode 409 untuk tagihan: `invoice_paid`, `payment_pending`, `invoice_cancelled`, `already_reviewed`.

`/admin/settings` bertambah `invoice_lead_days` (0 sampai 28), `bank_name`, `bank_account_number`, dan `bank_account_name`. Ketiga isian bank harus diisi semua atau dikosongkan semua.

## Tahap 7: ringkasan dan laporan (sudah ada)

Semuanya untuk pemilik. Pemasukan dihitung di bulan uangnya diterima, bukan bulan tagihannya.

| Endpoint | Keterangan |
|---|---|
| `GET /admin/summary` | Jumlah hunian dan yang terisi, tagihan telat, bukti dan permintaan yang menunggu, serta `months` untuk enam bulan terakhir |
| `GET /admin/expenses` | Filter `month=2027-01`, `page`. `meta.total_amount` berisi jumlah semua halaman |
| `POST /admin/expenses` | `{"property_id", "category", "description", "amount", "spent_on"}`. `property_id` `null` berarti pengeluaran umum |
| `PUT, DELETE /admin/expenses/{id}` | 204 |
| `GET /admin/reports` | `from=2027-01&to=2027-03`, paling lama 24 bulan. Bisa ditambah `property_id`. Menjawab `[{"month", "income", "expenses"}]` |
| `GET /admin/reports/export` | Parameter sama. File Excel berisi ringkasan dan rincian transaksi |
| `GET /admin/activity` | Siapa mengubah apa. 20 per halaman |

## Tahap 8: penyewa dan keluhan (sudah ada)

| Endpoint | Keterangan |
|---|---|
| `GET /tenant/leases` | Sewa sendiri yang sedang berjalan, beserta alamat dan peraturannya. Bisa lebih dari satu |
| `GET /tenant/complaints` | 100 keluhan terakhir milik sendiri |
| `POST /tenant/complaints` | `multipart/form-data`: `lease_id`, `title`, `description`, dan `photo` yang boleh kosong. 201, `{"id"}`. 409 `too_many_open` kalau sudah ada 10 yang belum selesai |
| `GET /admin/complaints` | Pemilik. Filter `status`, `page`. 20 per halaman |
| `PATCH /admin/complaints/{id}` | Pemilik. `{"status", "owner_note"}`. Status: `baru`, `dikerjakan`, `selesai` |
| `GET /complaints/{id}/photo` | Gambar JPG. Untuk pemilik, dan penyewa yang mengirimnya |

`/admin/summary` bertambah `new_complaints`.
