-- name: GenerateInvoices :exec
-- Membuat tagihan yang sudah waktunya muncul. Aman dijalankan berkali-kali,
-- karena satu sewa hanya boleh punya satu tagihan per bulan.
--
-- Tagihan pertama jatuh tempo paling awal di tanggal masuk. Sewa lama yang baru
-- dicatat hanya ditagih mulai bulan pencatatannya, supaya tidak tiba-tiba muncul
-- tunggakan bertahun-tahun.
--
-- Kalau jatuh tempo mengikuti tanggal masuk, setiap tagihan bernilai penuh. Kalau
-- tanggalnya disamakan untuk semua penyewa, bulan pertama dihitung per hari dan
-- dibulatkan ke ribuan. Tanpa ini, penyewa yang masuk tanggal 29 dengan jatuh
-- tempo tanggal 5 membayar dua bulan penuh dalam seminggu.
INSERT INTO invoices (lease_id, period, amount, due_date)
SELECT l.id, m.period::date,
    CASE
        WHEN m.period = date_trunc('month', l.start_date::timestamp)
             AND l.due_day <> least(extract(day FROM l.start_date), 28)
        THEN greatest(1000, round(
            l.monthly_rent
            * (extract(day FROM m.period + interval '1 month' - interval '1 day') - extract(day FROM l.start_date) + 1)
            / extract(day FROM m.period + interval '1 month' - interval '1 day')
            / 1000) * 1000)::bigint
        ELSE l.monthly_rent
    END,
    greatest(l.start_date, m.period::date + l.due_day - 1)
FROM leases l
CROSS JOIN settings s
CROSS JOIN LATERAL generate_series(
    date_trunc('month', greatest(l.start_date, (l.created_at AT TIME ZONE 'Asia/Jakarta')::date)::timestamp),
    (sqlc.arg('today')::date + s.invoice_lead_days)::timestamp,
    interval '1 month'
) AS m(period)
WHERE l.is_active
  AND greatest(l.start_date, m.period::date + l.due_day - 1) <= sqlc.arg('today')::date + s.invoice_lead_days
ON CONFLICT (lease_id, period) DO NOTHING;

-- name: ListInvoices :many
SELECT sqlc.embed(o), count(*) OVER () AS total
FROM invoice_overview o
WHERE (sqlc.narg('status')::text IS NULL OR o.status = sqlc.narg('status'))
  AND (sqlc.narg('period')::date IS NULL OR o.period = sqlc.narg('period'))
ORDER BY o.due_date DESC, o.tenant_name, o.id
LIMIT sqlc.arg('page_limit') OFFSET sqlc.arg('page_offset');

-- name: ListTenantInvoices :many
SELECT * FROM invoice_overview WHERE tenant_id = $1 AND status <> 'dibatalkan' ORDER BY due_date DESC, id DESC;

-- name: GetInvoice :one
SELECT * FROM invoice_overview WHERE id = $1;

-- name: UpdateInvoice :execrows
-- Tagihan yang sudah punya bukti atau sudah lunas tidak bisa diubah lagi.
UPDATE invoices i SET amount = $2, due_date = $3
WHERE i.id = $1 AND NOT i.is_cancelled
  AND NOT EXISTS (SELECT 1 FROM payments pay WHERE pay.invoice_id = i.id AND pay.status <> 'ditolak');

-- name: SetInvoiceCancelled :execrows
UPDATE invoices i SET is_cancelled = $2
WHERE i.id = $1
  AND NOT EXISTS (SELECT 1 FROM payments pay WHERE pay.invoice_id = i.id AND pay.status <> 'ditolak');

-- name: CancelInvoicesAfterLease :exec
-- Dipanggil saat sewa berakhir. Tagihan untuk masa setelah penyewa keluar
-- dibatalkan, sedangkan tunggakan sebelumnya tetap ada.
UPDATE invoices i SET is_cancelled = TRUE
FROM leases l
WHERE l.id = i.lease_id AND l.id = $1 AND NOT l.is_active
  AND (i.due_date > l.end_date OR (l.end_date = l.start_date AND i.due_date >= l.start_date))
  AND NOT EXISTS (SELECT 1 FROM payments pay WHERE pay.invoice_id = i.id AND pay.status <> 'ditolak');
