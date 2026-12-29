-- name: GetSummary :one
SELECT
    (SELECT count(*) FROM unit_catalog) AS units,
    (SELECT count(*) FROM unit_catalog WHERE status = 'terisi') AS occupied,
    (SELECT count(*) FROM unit_catalog WHERE status = 'perbaikan') AS maintenance,
    (SELECT count(*) FROM invoice_overview WHERE status = 'telat') AS overdue_count,
    (SELECT coalesce(sum(amount), 0) FROM invoice_overview WHERE status = 'telat')::bigint AS overdue_amount,
    (SELECT count(*) FROM payments WHERE status = 'menunggu') AS pending_payments,
    (SELECT count(*) FROM inquiries WHERE status = 'baru') AS new_inquiries,
    (SELECT count(*) FROM complaints WHERE status = 'baru') AS new_complaints;

-- name: ReportByMonth :many
-- Pemasukan dihitung di bulan uangnya diterima, bukan bulan tagihannya. Bulan
-- tanpa transaksi tetap muncul dengan nilai nol.
SELECT
    m.month::date AS month,
    (SELECT coalesce(sum(i.amount), 0)
     FROM payments pay
     JOIN invoices i ON i.id = pay.invoice_id
     JOIN leases l ON l.id = i.lease_id
     JOIN units u ON u.id = l.unit_id
     WHERE pay.status = 'diterima' AND pay.paid_on >= m.month AND pay.paid_on < m.month + interval '1 month'
       AND (sqlc.narg('property_id')::bigint IS NULL OR u.property_id = sqlc.narg('property_id')))::bigint AS income,
    (SELECT coalesce(sum(e.amount), 0)
     FROM expenses e
     WHERE e.spent_on >= m.month AND e.spent_on < m.month + interval '1 month'
       AND (sqlc.narg('property_id')::bigint IS NULL OR e.property_id = sqlc.narg('property_id')))::bigint AS expenses
FROM generate_series(sqlc.arg('first_month')::date::timestamp, sqlc.arg('last_month')::date::timestamp, interval '1 month') AS m(month)
ORDER BY m.month;

-- name: ReportTransactions :many
-- Rincian untuk file Excel, dari yang paling lama.
SELECT t.happened_on::date AS happened_on, t.kind::text AS kind, t.property_name::text AS property_name,
       t.description::text AS description, t.reference::text AS reference, t.amount::bigint AS amount
FROM (
    SELECT pay.paid_on AS happened_on, 'Pemasukan' AS kind, p.id AS property_id, p.name AS property_name,
           'Sewa ' || u.name || ', ' || te.name || ', ' || to_char(i.period, 'MM-YYYY') AS description,
           coalesce(pay.receipt_number, '') AS reference, i.amount AS amount, pay.id AS id
    FROM payments pay
    JOIN invoices i ON i.id = pay.invoice_id
    JOIN leases l ON l.id = i.lease_id
    JOIN users te ON te.id = l.tenant_id
    JOIN units u ON u.id = l.unit_id
    JOIN properties p ON p.id = u.property_id
    WHERE pay.status = 'diterima'
    UNION ALL
    SELECT e.spent_on, 'Pengeluaran', e.property_id, coalesce(p.name, 'Umum'),
           e.category || CASE WHEN e.description = '' THEN '' ELSE ': ' || e.description END, '', e.amount, e.id
    FROM expenses e
    LEFT JOIN properties p ON p.id = e.property_id
) t
WHERE t.happened_on >= sqlc.arg('first_month')::date
  AND t.happened_on < (sqlc.arg('last_month')::date + interval '1 month')
  AND (sqlc.narg('property_id')::bigint IS NULL OR t.property_id = sqlc.narg('property_id'))
ORDER BY t.happened_on, t.kind, t.id;

-- name: ListActivity :many
-- Nama yang dicatat saat kejadian didahulukan. Untuk sewa, tagihan, dan
-- pembayaran, namanya diambil dari data terkait.
SELECT
    a.id, a.action, a.entity_type, a.created_at,
    coalesce(actor.name, '')::text AS actor_name,
    coalesce(
        CASE a.entity_type
            WHEN 'lease' THEN (SELECT te.name || ', ' || u.name FROM leases l JOIN users te ON te.id = l.tenant_id JOIN units u ON u.id = l.unit_id WHERE l.id = a.entity_id)
            WHEN 'invoice' THEN (SELECT o.tenant_name || ', ' || to_char(o.period, 'MM-YYYY') FROM invoice_overview o WHERE o.id = a.entity_id)
            WHEN 'payment' THEN (SELECT o.tenant_name || ', ' || to_char(o.period, 'MM-YYYY') FROM payments pay JOIN invoice_overview o ON o.id = pay.invoice_id WHERE pay.id = a.entity_id)
        END,
        nullif(a.details ->> 'name', ''),
        CASE a.entity_type
            WHEN 'property' THEN (SELECT p.name FROM properties p WHERE p.id = a.entity_id)
            WHEN 'unit' THEN (SELECT u.name FROM units u WHERE u.id = a.entity_id)
        END,
        ''
    )::text AS subject,
    count(*) OVER () AS total
FROM activity_logs a
LEFT JOIN users actor ON actor.id = a.actor_id
ORDER BY a.created_at DESC, a.id DESC
LIMIT sqlc.arg('page_limit') OFFSET sqlc.arg('page_offset');
