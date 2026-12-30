-- name: GenerateInvoices :exec
-- Membuat tagihan sewa yang sudah waktunya muncul. Aman dijalankan berkali-kali,
-- karena satu sewa hanya boleh punya satu tagihan sewa per bulan.
--
-- Tagihan pertama jatuh tempo paling awal di tanggal masuk. Kalau jatuh tempo
-- mengikuti tanggal masuk, setiap tagihan bernilai penuh. Kalau tanggalnya
-- berbeda, bulan pertama dihitung per hari dan dibulatkan ke ribuan, supaya
-- penyewa yang masuk di akhir bulan tidak membayar dua bulan penuh sekaligus.
INSERT INTO invoices (lease_id, period, amount, due_date)
SELECT l.id, m.period::date,
    CASE
        WHEN m.period = date_trunc('month', l.start_date::timestamp) AND l.due_day <> extract(day FROM l.start_date)
        THEN greatest(1000, round(
            l.monthly_rent * (extract(day FROM last.day) - extract(day FROM l.start_date) + 1) / extract(day FROM last.day) / 1000
        ) * 1000)::bigint
        ELSE l.monthly_rent
    END,
    due.day
FROM leases l
CROSS JOIN settings s
CROSS JOIN LATERAL generate_series(
    greatest(date_trunc('month', l.start_date::timestamp), l.billing_start::timestamp),
    (sqlc.arg('today')::date + s.invoice_lead_days)::timestamp,
    interval '1 month'
) AS m(period)
CROSS JOIN LATERAL (SELECT (m.period + interval '1 month' - interval '1 day')::date AS day) last
CROSS JOIN LATERAL (SELECT greatest(l.start_date, least(m.period::date + l.due_day - 1, last.day)) AS day) due
WHERE l.is_active AND l.monthly_rent > 0 AND due.day <= sqlc.arg('today')::date + s.invoice_lead_days
ON CONFLICT (lease_id, period) WHERE description = '' DO NOTHING;

-- name: ListInvoices :many
-- Status "sebagian" juga memuat tagihan telat yang sudah dibayar sebagian.
SELECT sqlc.embed(o), count(*) OVER () AS total
FROM invoice_overview o
WHERE (sqlc.narg('status')::text IS NULL
       OR o.status = sqlc.narg('status')
       OR (sqlc.narg('status') = 'sebagian' AND o.paid > 0 AND o.remaining > 0))
  AND (sqlc.narg('period')::date IS NULL OR o.period = sqlc.narg('period'))
  AND (sqlc.narg('property_type')::property_type IS NULL OR o.property_type = sqlc.narg('property_type'))
  AND (sqlc.narg('search')::text IS NULL
       OR strpos(lower(concat_ws(' ', o.tenant_name, o.unit_name, o.description)), lower(sqlc.narg('search'))) > 0)
ORDER BY o.due_date DESC, o.tenant_name, o.id
LIMIT sqlc.arg('page_limit') OFFSET sqlc.arg('page_offset');

-- name: ListInvoicePayments :many
SELECT id, invoice_id, method, status, amount, note, paid_on, reject_reason, created_at,
       (proof_public_id IS NOT NULL)::boolean AS has_proof
FROM payments
WHERE invoice_id = ANY (sqlc.arg('invoice_ids')::bigint[])
ORDER BY created_at DESC, id DESC;

-- name: ListTenantInvoices :many
SELECT * FROM invoice_overview WHERE tenant_id = $1 AND status <> 'dibatalkan' ORDER BY due_date DESC, id DESC;

-- name: CreateInvoice :one
-- Tagihan di luar sewa bulanan. Boleh juga untuk sewa yang sudah berakhir.
INSERT INTO invoices (lease_id, period, description, amount, due_date)
SELECT l.id, date_trunc('month', sqlc.arg('due_date')::date::timestamp)::date, sqlc.arg('description')::text, sqlc.arg('amount')::bigint, sqlc.arg('due_date')::date
FROM leases l WHERE l.id = sqlc.arg('lease_id')
RETURNING id;

-- name: GetInvoice :one
SELECT * FROM invoice_overview WHERE id = $1;

-- name: UpdateInvoice :execrows
-- Tagihan yang lunas, atau yang buktinya sedang diperiksa, tidak bisa diubah.
UPDATE invoices i SET amount = $2, due_date = $3
FROM invoice_overview o
WHERE i.id = $1 AND o.id = i.id AND o.status IN ('belum_bayar', 'telat', 'sebagian') AND o.paid <= $2;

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
