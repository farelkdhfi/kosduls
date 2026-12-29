-- name: CountRecentInquiries :one
SELECT count(*) FROM inquiries WHERE sender_ip = $1 AND created_at > now() - interval '1 hour';

-- name: CreateInquiry :exec
INSERT INTO inquiries (unit_id, type, name, phone, preferred_date, message, sender_ip)
VALUES ($1, $2, $3, $4, $5, $6, $7);

-- name: ListInquiries :many
SELECT
    i.id, i.type, i.status, i.name, i.phone, i.preferred_date, i.message, i.owner_note, i.created_at,
    i.unit_id, u.name AS unit_name, p.name AS property_name,
    count(*) OVER () AS total
FROM inquiries i
JOIN units u ON u.id = i.unit_id
JOIN properties p ON p.id = u.property_id
WHERE sqlc.narg('status')::inquiry_status IS NULL OR i.status = sqlc.narg('status')
ORDER BY i.created_at DESC, i.id DESC
LIMIT sqlc.arg('page_limit') OFFSET sqlc.arg('page_offset');

-- name: UpdateInquiry :one
UPDATE inquiries SET status = $2, owner_note = $3, updated_at = now() WHERE id = $1 RETURNING name;
