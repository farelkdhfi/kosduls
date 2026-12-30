-- name: ListAdminProperties :many
SELECT
    p.id, p.name, p.type, p.city, p.is_published,
    count(c.id) AS unit_count,
    count(c.id) FILTER (WHERE c.status = 'terisi') AS occupied_count,
    coalesce((
        SELECT ph.public_id FROM photos ph WHERE ph.property_id = p.id ORDER BY ph.sort_order, ph.id LIMIT 1
    ), max(c.cover_public_id), '')::text AS cover_public_id
FROM properties p
LEFT JOIN unit_catalog c ON c.property_id = p.id
GROUP BY p.id
ORDER BY p.name, p.id;

-- name: GetProperty :one
SELECT * FROM properties WHERE id = $1;

-- name: CreateProperty :one
INSERT INTO properties (slug, type, name, description, occupant_policy, address, city, latitude, longitude, rules, is_published)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
RETURNING id;

-- name: UpdateProperty :execrows
-- slug tidak ikut berubah, supaya tautan yang sudah dibagikan tetap bisa dibuka.
UPDATE properties
SET type = $2, name = $3, description = $4, occupant_policy = $5, address = $6, city = $7,
    latitude = $8, longitude = $9, rules = $10, is_published = $11, updated_at = now()
WHERE id = $1;

-- name: DeleteProperty :execrows
DELETE FROM properties WHERE id = $1;

-- name: ListPropertyUnits :many
SELECT id, slug, name, category, description, monthly_price, size_m2, status, under_maintenance, facility_slugs, facility_names
FROM unit_catalog
WHERE property_id = $1
ORDER BY name, id;

-- name: ListUnitsOverview :many
-- Semua unit beserta penghuninya. Tunggakan hanya memuat tagihan yang sudah lewat
-- jatuh tempo.
SELECT
    c.id, c.name, c.category, c.monthly_price, c.status, c.is_published, c.property_id, c.property_name, c.property_type,
    l.id AS lease_id, l.monthly_rent, l.due_day, l.start_date, t.id AS tenant_id, t.name AS tenant_name, t.phone AS tenant_phone,
    coalesce((SELECT sum(o.remaining) FROM invoice_overview o WHERE o.lease_id = l.id AND o.status = 'telat'), 0)::bigint AS arrears
FROM unit_catalog c
LEFT JOIN leases l ON l.unit_id = c.id AND l.is_active
LEFT JOIN users t ON t.id = l.tenant_id
ORDER BY c.property_type, c.property_name, c.name, c.id;

-- name: CreateUnit :one
WITH unit AS (
    INSERT INTO units (property_id, slug, name, category, description, monthly_price, size_m2, under_maintenance)
    VALUES (sqlc.arg('property_id'), sqlc.arg('slug'), sqlc.arg('name'), sqlc.arg('category'), sqlc.arg('description'),
            sqlc.arg('monthly_price'), sqlc.arg('size_m2'), sqlc.arg('under_maintenance'))
    RETURNING id
), added AS (
    INSERT INTO unit_facilities (unit_id, facility_id)
    SELECT unit.id, f.id FROM unit, facilities f WHERE f.slug = ANY (sqlc.arg('facilities')::text[])
)
SELECT id FROM unit;

-- name: UpdateUnit :one
WITH unit AS (
    UPDATE units
    SET name = sqlc.arg('name'), category = sqlc.arg('category'), description = sqlc.arg('description'), monthly_price = sqlc.arg('monthly_price'),
        size_m2 = sqlc.arg('size_m2'), under_maintenance = sqlc.arg('under_maintenance'), updated_at = now()
    WHERE units.id = sqlc.arg('id')
    RETURNING units.id
), chosen AS (
    SELECT f.id FROM facilities f WHERE f.slug = ANY (sqlc.arg('facilities')::text[])
), removed AS (
    DELETE FROM unit_facilities uf USING unit
    WHERE uf.unit_id = unit.id AND uf.facility_id NOT IN (SELECT chosen.id FROM chosen)
), added AS (
    INSERT INTO unit_facilities (unit_id, facility_id)
    SELECT unit.id, chosen.id FROM unit, chosen
    ON CONFLICT DO NOTHING
)
SELECT id FROM unit;

-- name: DeleteUnit :execrows
DELETE FROM units WHERE id = $1;

-- name: LogActivity :exec
INSERT INTO activity_logs (actor_id, action, entity_type, entity_id, details) VALUES ($1, $2, $3, $4, $5);
