-- name: SubmitPayment :one
-- Tidak ada baris yang kembali kalau tagihannya bukan milik penyewa ini.
INSERT INTO payments (invoice_id, method, amount, paid_on, proof_public_id, submitted_by)
SELECT i.id, 'transfer', sqlc.arg('amount')::bigint, sqlc.arg('paid_on')::date, sqlc.arg('proof_public_id')::text, l.tenant_id
FROM invoices i
JOIN leases l ON l.id = i.lease_id
WHERE i.id = sqlc.arg('invoice_id') AND l.tenant_id = sqlc.arg('tenant_id') AND NOT i.is_cancelled
RETURNING id;

-- name: RecordPayment :one
-- Pembayaran yang dicatat pemilik langsung dianggap diterima.
INSERT INTO payments (invoice_id, method, amount, note, status, paid_on, submitted_by, reviewed_by, reviewed_at, receipt_number)
SELECT i.id, sqlc.arg('method')::payment_method, sqlc.arg('amount')::bigint, sqlc.arg('note')::text, 'diterima', sqlc.arg('paid_on')::date,
       sqlc.arg('owner_id')::bigint, sqlc.arg('owner_id')::bigint, now(),
       'KWT-' || to_char(now() AT TIME ZONE 'Asia/Jakarta', 'YYYY') || '-' || lpad(nextval('receipt_number_seq')::text, 5, '0')
FROM invoices i
WHERE i.id = sqlc.arg('invoice_id') AND NOT i.is_cancelled
  AND NOT EXISTS (SELECT 1 FROM payments pay WHERE pay.invoice_id = i.id AND pay.status = 'menunggu')
RETURNING id;

-- name: AcceptPayment :execrows
-- Jumlahnya boleh dikoreksi kalau uang yang masuk berbeda dari yang diisi penyewa.
UPDATE payments
SET status = 'diterima', reviewed_by = sqlc.arg('owner_id')::bigint, reviewed_at = now(),
    amount = coalesce(sqlc.narg('amount')::bigint, amount), note = sqlc.arg('note')::text,
    receipt_number = 'KWT-' || to_char(now() AT TIME ZONE 'Asia/Jakarta', 'YYYY') || '-' || lpad(nextval('receipt_number_seq')::text, 5, '0')
WHERE id = sqlc.arg('id') AND status = 'menunggu';

-- name: RejectPayment :execrows
-- Berlaku juga untuk pembayaran yang telanjur diterima. Nomor kwitansinya
-- tetap tersimpan sebagai jejak, tapi kwitansinya tidak bisa diunduh lagi.
UPDATE payments
SET status = 'ditolak', reject_reason = sqlc.arg('reason')::text, reviewed_by = sqlc.arg('owner_id')::bigint, reviewed_at = now()
WHERE id = sqlc.arg('id') AND status IN ('menunggu', 'diterima');

-- name: ListPayments :many
SELECT
    pay.id, pay.method, pay.status, pay.amount, pay.note, pay.paid_on, pay.reject_reason, pay.receipt_number, pay.created_at,
    (pay.proof_public_id IS NOT NULL)::boolean AS has_proof,
    o.id AS invoice_id, o.period, o.description, o.amount AS invoice_amount, o.remaining,
    o.tenant_name, o.tenant_phone, o.unit_name, o.property_name,
    count(*) OVER () AS total
FROM payments pay
JOIN invoice_overview o ON o.id = pay.invoice_id
WHERE (sqlc.narg('status')::payment_status IS NULL OR pay.status = sqlc.narg('status'))
  AND (sqlc.narg('property_type')::property_type IS NULL OR o.property_type = sqlc.narg('property_type'))
ORDER BY pay.created_at DESC, pay.id DESC
LIMIT sqlc.arg('page_limit') OFFSET sqlc.arg('page_offset');

-- name: GetPayment :one
-- Sisa di kwitansi dihitung saat pembayaran itu diterima, jadi kwitansi lama tidak
-- berubah setelah ada pembayaran berikutnya.
SELECT
    pay.id, pay.invoice_id, pay.method, pay.status, pay.amount, pay.note, pay.paid_on, pay.proof_public_id, pay.receipt_number, pay.reviewed_at,
    coalesce(r.name, '')::text AS reviewer_name,
    (o.amount - (
        SELECT coalesce(sum(x.amount), 0) FROM payments x
        WHERE x.invoice_id = pay.invoice_id AND x.status = 'diterima' AND (x.reviewed_at, x.id) <= (pay.reviewed_at, pay.id)
    ))::bigint AS remaining_after,
    o.period, o.description, o.tenant_id, o.tenant_name, o.unit_name, o.property_name
FROM payments pay
JOIN invoice_overview o ON o.id = pay.invoice_id
LEFT JOIN users r ON r.id = pay.reviewed_by
WHERE pay.id = $1;
