-- name: GetSettings :one
SELECT * FROM settings;

-- name: UpdateSettings :exec
UPDATE settings
SET whatsapp = $1, default_due_day = $2, default_deposit = $3, bank_name = $4,
    bank_account_number = $5, bank_account_name = $6, invoice_lead_days = $7, updated_at = now();

-- name: ListSiteImages :many
SELECT slot, public_id FROM site_images;

-- name: SaveSiteImage :one
-- Menjawab file yang lama, atau kosong kalau sebelumnya memakai ilustrasi.
WITH old AS (SELECT s.public_id FROM site_images s WHERE s.slot = sqlc.arg('slot'))
INSERT INTO site_images (slot, public_id) VALUES (sqlc.arg('slot'), sqlc.arg('public_id'))
ON CONFLICT (slot) DO UPDATE SET public_id = excluded.public_id, updated_at = now()
RETURNING coalesce((SELECT old.public_id FROM old), '')::text AS old_public_id;

-- name: DeleteSiteImage :one
DELETE FROM site_images WHERE slot = $1 RETURNING public_id;
