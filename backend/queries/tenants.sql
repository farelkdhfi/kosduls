-- name: ListTenants :many
SELECT
    t.id, t.name, t.email, t.phone, t.is_active,
    coalesce(string_agg(u.name || ', ' || p.name, '; ' ORDER BY p.name, u.name), '')::text AS living_in
FROM users t
LEFT JOIN leases l ON l.tenant_id = t.id AND l.is_active
LEFT JOIN units u ON u.id = l.unit_id
LEFT JOIN properties p ON p.id = u.property_id
WHERE t.role = 'tenant'
GROUP BY t.id
ORDER BY t.name, t.id;

-- name: GetTenant :one
SELECT * FROM users WHERE id = $1 AND role = 'tenant';

-- name: UpdateTenant :execrows
UPDATE users SET name = $2, email = $3, phone = $4, is_active = $5, updated_at = now()
WHERE id = $1 AND role = 'tenant';

-- name: ListTenantLeases :many
SELECT
    l.id, l.start_date, l.end_date, l.monthly_rent, l.deposit, l.due_day, l.is_active,
    u.name AS unit_name, p.id AS property_id, p.name AS property_name
FROM leases l
JOIN units u ON u.id = l.unit_id
JOIN properties p ON p.id = u.property_id
WHERE l.tenant_id = $1
ORDER BY l.is_active DESC, l.start_date DESC, l.id DESC;

-- name: ListAvailableUnits :many
SELECT id, name, property_name, property_type, monthly_price
FROM unit_catalog
WHERE status = 'tersedia'
ORDER BY property_name, name, id;

-- name: CreateLease :one
-- Tidak ada baris yang kembali kalau akunnya bukan penyewa aktif, atau
-- huniannya tidak ada atau sedang diperbaiki.
INSERT INTO leases (unit_id, tenant_id, start_date, monthly_rent, deposit, due_day, billing_start)
SELECT u.id, t.id, sqlc.arg('start_date')::date, sqlc.arg('monthly_rent')::bigint, sqlc.arg('deposit')::bigint, sqlc.arg('due_day')::smallint, sqlc.arg('billing_start')::date
FROM units u, users t
WHERE u.id = sqlc.arg('unit_id') AND NOT u.under_maintenance
  AND t.id = sqlc.arg('tenant_id') AND t.role = 'tenant' AND t.is_active
RETURNING id;

-- name: GetLease :one
SELECT * FROM leases WHERE id = $1;

-- name: UpdateLease :execrows
-- Penghuni gratis yang mulai membayar ditagih sejak bulan ini, bukan sejak ia masuk.
UPDATE leases
SET billing_start = CASE
        WHEN monthly_rent = 0 AND sqlc.arg('monthly_rent')::bigint > 0
        THEN greatest(billing_start, date_trunc('month', sqlc.arg('today')::date::timestamp)::date)
        ELSE billing_start
    END,
    monthly_rent = sqlc.arg('monthly_rent')::bigint, deposit = sqlc.arg('deposit')::bigint, due_day = sqlc.arg('due_day')::smallint, updated_at = now()
WHERE id = sqlc.arg('id') AND is_active;

-- name: EndLease :execrows
UPDATE leases SET is_active = FALSE, end_date = $2, updated_at = now()
WHERE id = $1 AND is_active;
