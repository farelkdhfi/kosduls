-- name: ListTenantActiveLeases :many
SELECT l.id, l.start_date, l.monthly_rent, l.deposit, l.due_day, u.name AS unit_name, u.slug AS unit_slug,
       p.name AS property_name, p.address, p.city, p.latitude, p.longitude, p.rules
FROM leases l
JOIN units u ON u.id = l.unit_id
JOIN properties p ON p.id = u.property_id
WHERE l.tenant_id = $1 AND l.is_active
ORDER BY l.start_date, l.id;

-- name: CountOpenComplaints :one
SELECT count(*) FROM complaints c JOIN leases l ON l.id = c.lease_id
WHERE l.tenant_id = $1 AND c.status <> 'selesai';

-- name: CreateComplaint :one
-- Tidak ada baris yang kembali kalau sewanya bukan milik penyewa ini atau sudah berakhir.
INSERT INTO complaints (lease_id, title, description, photo_public_id)
SELECT l.id, sqlc.arg('title')::text, sqlc.arg('description')::text, sqlc.narg('photo_public_id')::text
FROM leases l
WHERE l.id = sqlc.arg('lease_id') AND l.tenant_id = sqlc.arg('tenant_id') AND l.is_active
RETURNING id;

-- name: ListTenantComplaints :many
SELECT c.id, c.title, c.description, c.status, c.owner_note, c.created_at, c.updated_at,
       (c.photo_public_id IS NOT NULL)::boolean AS has_photo, u.name AS unit_name, p.name AS property_name
FROM complaints c
JOIN leases l ON l.id = c.lease_id
JOIN units u ON u.id = l.unit_id
JOIN properties p ON p.id = u.property_id
WHERE l.tenant_id = $1
ORDER BY c.created_at DESC, c.id DESC
LIMIT 100;

-- name: ListComplaints :many
SELECT c.id, c.title, c.description, c.status, c.owner_note, c.created_at, c.updated_at,
       (c.photo_public_id IS NOT NULL)::boolean AS has_photo, u.name AS unit_name, p.name AS property_name,
       t.id AS tenant_id, t.name AS tenant_name, t.phone AS tenant_phone, count(*) OVER () AS total
FROM complaints c
JOIN leases l ON l.id = c.lease_id
JOIN users t ON t.id = l.tenant_id
JOIN units u ON u.id = l.unit_id
JOIN properties p ON p.id = u.property_id
WHERE sqlc.narg('status')::complaint_status IS NULL OR c.status = sqlc.narg('status')
ORDER BY c.created_at DESC, c.id DESC
LIMIT sqlc.arg('page_limit') OFFSET sqlc.arg('page_offset');

-- name: UpdateComplaint :one
UPDATE complaints c SET status = sqlc.arg('status'), owner_note = sqlc.arg('owner_note'), updated_at = now()
FROM (SELECT b.id, b.status FROM complaints b WHERE b.id = sqlc.arg('id') FOR UPDATE) old
WHERE c.id = old.id
RETURNING c.title, old.status AS old_status;

-- name: GetComplaintPhoto :one
SELECT c.photo_public_id, l.tenant_id FROM complaints c JOIN leases l ON l.id = c.lease_id WHERE c.id = $1;
