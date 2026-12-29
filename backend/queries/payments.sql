-- name: SubmitPayment :one
-- Tidak ada baris yang kembali kalau tagihannya bukan milik penyewa ini.
INSERT INTO payments (invoice_id, method, paid_on, proof_public_id, submitted_by)
SELECT i.id, 'transfer', sqlc.arg('paid_on')::date, sqlc.arg('proof_public_id')::text, l.tenant_id
FROM invoices i
JOIN leases l ON l.id = i.lease_id
WHERE i.id = sqlc.arg('invoice_id') AND l.tenant_id = sqlc.arg('tenant_id') AND NOT i.is_cancelled
RETURNING id;

-- name: RecordCashPayment :one
INSERT INTO payments (invoice_id, method, status, paid_on, submitted_by, reviewed_by, reviewed_at, receipt_number)
SELECT i.id, 'tunai', 'diterima', sqlc.arg('paid_on')::date, sqlc.arg('owner_id')::bigint, sqlc.arg('owner_id')::bigint, now(),
       'KWT-' || to_char(now() AT TIME ZONE 'Asia/Jakarta', 'YYYY') || '-' || lpad(nextval('receipt_number_seq')::text, 5, '0')
FROM invoices i
WHERE i.id = sqlc.arg('invoice_id') AND NOT i.is_cancelled
RETURNING id;

-- name: AcceptPayment :execrows
UPDATE payments
SET status = 'diterima', reviewed_by = sqlc.arg('owner_id')::bigint, reviewed_at = now(),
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
    pay.id, pay.method, pay.status, pay.paid_on, pay.reject_reason, pay.receipt_number, pay.created_at,
    (pay.proof_public_id IS NOT NULL)::boolean AS has_proof,
    o.id AS invoice_id, o.period, o.amount, o.tenant_name, o.tenant_phone, o.unit_name, o.property_name,
    count(*) OVER () AS total
FROM payments pay
JOIN invoice_overview o ON o.id = pay.invoice_id
WHERE sqlc.narg('status')::payment_status IS NULL OR pay.status = sqlc.narg('status')
ORDER BY pay.created_at DESC, pay.id DESC
LIMIT sqlc.arg('page_limit') OFFSET sqlc.arg('page_offset');

-- name: ListTenantPayments :many
SELECT pay.id, pay.invoice_id, pay.method, pay.status, pay.paid_on, pay.reject_reason, pay.created_at,
       (pay.proof_public_id IS NOT NULL)::boolean AS has_proof
FROM payments pay
JOIN invoices i ON i.id = pay.invoice_id
JOIN leases l ON l.id = i.lease_id
WHERE l.tenant_id = $1
ORDER BY pay.created_at DESC, pay.id DESC;

-- name: GetPayment :one
SELECT
    pay.id, pay.method, pay.status, pay.paid_on, pay.proof_public_id, pay.receipt_number, pay.reviewed_at,
    coalesce(r.name, '')::text AS reviewer_name,
    o.period, o.amount, o.tenant_id, o.tenant_name, o.unit_name, o.property_name
FROM payments pay
JOIN invoice_overview o ON o.id = pay.invoice_id
LEFT JOIN users r ON r.id = pay.reviewed_by
WHERE pay.id = $1;
