-- name: GetSummary :one
SELECT
    (SELECT count(*) FROM unit_catalog) AS units,
    (SELECT count(*) FROM unit_catalog WHERE status = 'terisi') AS occupied,
    (SELECT count(*) FROM unit_catalog WHERE status = 'perbaikan') AS maintenance,
    (SELECT count(*) FROM invoice_overview WHERE status = 'telat') AS overdue_count,
    (SELECT coalesce(sum(remaining), 0) FROM invoice_overview WHERE status = 'telat')::bigint AS overdue_amount,
    (SELECT count(*) FROM payments WHERE status = 'menunggu') AS pending_payments,
    (SELECT count(*) FROM inquiries WHERE status = 'baru') AS new_inquiries,
    (SELECT count(*) FROM complaints WHERE status = 'baru') AS new_complaints;

-- name: ReportByMonth :many
-- Pemasukan dihitung di tanggal uangnya diterima, pengeluaran di tanggal uangnya
-- keluar, dan tagihan di tanggal jatuh temponya. Pengeluaran tanpa properti masuk
-- ke kelompok "umum".
SELECT e.month::date AS month, e.segment::text AS segment,
       sum(e.billed)::bigint AS billed, sum(e.remaining)::bigint AS remaining, sum(e.income)::bigint AS income, sum(e.expenses)::bigint AS expenses
FROM (
    SELECT date_trunc('month', pay.paid_on::timestamp) AS month, o.property_type::text AS segment, o.property_id,
           0 AS billed, 0 AS remaining, pay.amount AS income, 0 AS expenses
    FROM payments pay
    JOIN invoice_overview o ON o.id = pay.invoice_id
    WHERE pay.status = 'diterima' AND pay.paid_on BETWEEN sqlc.arg('first_day')::date AND sqlc.arg('last_day')::date
    UNION ALL
    SELECT date_trunc('month', o.due_date::timestamp), o.property_type::text, o.property_id, o.amount, o.remaining, 0, 0
    FROM invoice_overview o
    WHERE o.status <> 'dibatalkan' AND o.due_date BETWEEN sqlc.arg('first_day')::date AND sqlc.arg('last_day')::date
    UNION ALL
    SELECT date_trunc('month', x.spent_on::timestamp), coalesce(p.type::text, 'umum'), x.property_id, 0, 0, 0, x.amount
    FROM expenses x
    LEFT JOIN properties p ON p.id = x.property_id
    WHERE x.spent_on BETWEEN sqlc.arg('first_day')::date AND sqlc.arg('last_day')::date
) e
WHERE (sqlc.narg('property_type')::text IS NULL OR e.segment = sqlc.narg('property_type'))
  AND (sqlc.narg('property_id')::bigint IS NULL OR e.property_id = sqlc.narg('property_id'))
GROUP BY e.month, e.segment
ORDER BY e.month, e.segment;

-- name: ReportByUnit :many
SELECT u.id, u.name, u.category, p.name AS property_name, p.type AS property_type,
       coalesce(bill.billed, 0)::bigint AS billed, coalesce(bill.remaining, 0)::bigint AS remaining, coalesce(cash.income, 0)::bigint AS income
FROM units u
JOIN properties p ON p.id = u.property_id
LEFT JOIN (
    SELECT o.unit_id, sum(o.amount) AS billed, sum(o.remaining) AS remaining
    FROM invoice_overview o
    WHERE o.status <> 'dibatalkan' AND o.due_date BETWEEN sqlc.arg('first_day')::date AND sqlc.arg('last_day')::date
    GROUP BY o.unit_id
) bill ON bill.unit_id = u.id
LEFT JOIN (
    SELECT o.unit_id, sum(pay.amount) AS income
    FROM payments pay
    JOIN invoice_overview o ON o.id = pay.invoice_id
    WHERE pay.status = 'diterima' AND pay.paid_on BETWEEN sqlc.arg('first_day')::date AND sqlc.arg('last_day')::date
    GROUP BY o.unit_id
) cash ON cash.unit_id = u.id
WHERE (sqlc.narg('property_type')::property_type IS NULL OR p.type = sqlc.narg('property_type'))
  AND (sqlc.narg('property_id')::bigint IS NULL OR p.id = sqlc.narg('property_id'))
ORDER BY p.type, p.name, u.name, u.id;

-- name: ReportInvoices :many
SELECT o.due_date, o.period, o.description, o.unit_name, o.property_name, o.tenant_name, o.amount, o.paid, o.remaining, o.status
FROM invoice_overview o
WHERE o.status <> 'dibatalkan' AND o.due_date BETWEEN sqlc.arg('first_day')::date AND sqlc.arg('last_day')::date
  AND (sqlc.narg('property_type')::property_type IS NULL OR o.property_type = sqlc.narg('property_type'))
  AND (sqlc.narg('property_id')::bigint IS NULL OR o.property_id = sqlc.narg('property_id'))
ORDER BY o.due_date, o.property_name, o.unit_name, o.id;

-- name: ReportPayments :many
SELECT pay.paid_on, pay.method, pay.amount, pay.note, coalesce(pay.receipt_number, '')::text AS receipt_number,
       o.period, o.description, o.unit_name, o.property_name, o.tenant_name
FROM payments pay
JOIN invoice_overview o ON o.id = pay.invoice_id
WHERE pay.status = 'diterima' AND pay.paid_on BETWEEN sqlc.arg('first_day')::date AND sqlc.arg('last_day')::date
  AND (sqlc.narg('property_type')::property_type IS NULL OR o.property_type = sqlc.narg('property_type'))
  AND (sqlc.narg('property_id')::bigint IS NULL OR o.property_id = sqlc.narg('property_id'))
ORDER BY pay.paid_on, pay.id;

-- name: ReportExpenses :many
SELECT e.spent_on, coalesce(p.name, 'Umum')::text AS property_name, e.category, e.description, e.amount
FROM expenses e
LEFT JOIN properties p ON p.id = e.property_id
WHERE e.spent_on BETWEEN sqlc.arg('first_day')::date AND sqlc.arg('last_day')::date
  AND (sqlc.narg('property_type')::property_type IS NULL OR p.type = sqlc.narg('property_type'))
  AND (sqlc.narg('property_id')::bigint IS NULL OR p.id = sqlc.narg('property_id'))
ORDER BY e.spent_on, e.id;

-- name: ListActivity :many
-- Nama yang dicatat saat kejadian didahulukan. Untuk sewa, tagihan, dan
-- pembayaran, namanya diambil dari data terkait.
SELECT
    a.id, a.action, a.entity_type, a.created_at,
    coalesce(actor.name, '')::text AS actor_name,
    coalesce(
        CASE a.entity_type
            WHEN 'lease' THEN (SELECT te.name || ', ' || u.name FROM leases l JOIN users te ON te.id = l.tenant_id JOIN units u ON u.id = l.unit_id WHERE l.id = a.entity_id)
            WHEN 'invoice' THEN (SELECT o.tenant_name || ', ' || coalesce(nullif(o.description, ''), to_char(o.period, 'MM-YYYY')) FROM invoice_overview o WHERE o.id = a.entity_id)
            WHEN 'payment' THEN (SELECT o.tenant_name || ', ' || coalesce(nullif(o.description, ''), to_char(o.period, 'MM-YYYY')) FROM payments pay JOIN invoice_overview o ON o.id = pay.invoice_id WHERE pay.id = a.entity_id)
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
