-- name: GetSettings :one
SELECT * FROM settings;

-- name: UpdateSettings :exec
UPDATE settings
SET whatsapp = $1, default_due_day = $2, default_deposit = $3, bank_name = $4,
    bank_account_number = $5, bank_account_name = $6, invoice_lead_days = $7, updated_at = now();
