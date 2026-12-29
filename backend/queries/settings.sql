-- name: GetSettings :one
SELECT * FROM settings;

-- name: UpdateSettings :exec
UPDATE settings SET whatsapp = $1, default_due_day = $2, default_deposit = $3, updated_at = now();
