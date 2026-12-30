-- name: GetUserByEmail :one
SELECT * FROM users WHERE lower(email) = lower(sqlc.arg('email')::text);

-- name: CreateUser :one
INSERT INTO users (role, name, email, phone, password_hash, must_change_password)
VALUES ($1, $2, $3, $4, $5, $6)
RETURNING *;

-- name: SetPassword :exec
-- Mengganti password sekaligus mengeluarkan semua sesi, dalam satu perintah.
WITH removed AS (DELETE FROM sessions WHERE user_id = sqlc.arg('user_id'))
UPDATE users
SET password_hash = sqlc.arg('password_hash'),
    must_change_password = sqlc.arg('must_change_password'),
    updated_at = now()
WHERE id = sqlc.arg('user_id');

-- name: CreateSession :exec
INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3);

-- name: GetSessionUser :one
-- Akun yang dinonaktifkan atau dihapus emailnya langsung kehilangan akses, walau
-- sesinya masih ada.
SELECT u.* FROM sessions s
JOIN users u ON u.id = s.user_id
WHERE s.token_hash = $1 AND s.expires_at > now() AND u.is_active AND u.email <> '';

-- name: DeleteSession :exec
DELETE FROM sessions WHERE token_hash = $1;

-- name: AddLoginAttempt :one
INSERT INTO login_attempts (email, ip) VALUES ($1, $2) RETURNING id;

-- name: DeleteLoginAttempt :exec
DELETE FROM login_attempts WHERE id = $1;

-- name: CountLoginAttempts :one
SELECT
    count(*) FILTER (WHERE email = sqlc.arg('email') AND ip = sqlc.arg('ip')) AS by_email_and_ip,
    count(*) FILTER (WHERE ip = sqlc.arg('ip')) AS by_ip,
    count(*) FILTER (WHERE email = sqlc.arg('email')) AS by_email
FROM login_attempts
WHERE (email = sqlc.arg('email') OR ip = sqlc.arg('ip'))
  AND created_at > now() - interval '15 minutes';

-- name: ClearLoginAttempts :exec
DELETE FROM login_attempts WHERE email = $1 AND ip = $2;

-- name: DeleteExpiredAuthData :exec
WITH old_attempts AS (DELETE FROM login_attempts WHERE created_at < now() - interval '1 day')
DELETE FROM sessions WHERE expires_at < now();
