-- name: ListExpenses :many
SELECT e.id, e.property_id, coalesce(p.name, '')::text AS property_name, e.category, e.description, e.amount, e.spent_on,
       count(*) OVER () AS total, (sum(e.amount) OVER ())::bigint AS total_amount
FROM expenses e
LEFT JOIN properties p ON p.id = e.property_id
WHERE (sqlc.narg('month')::date IS NULL
       OR (e.spent_on >= sqlc.narg('month') AND e.spent_on < sqlc.narg('month') + interval '1 month'))
  AND (sqlc.narg('segment')::text IS NULL OR coalesce(p.type::text, 'umum') = sqlc.narg('segment'))
ORDER BY e.spent_on DESC, e.id DESC
LIMIT sqlc.arg('page_limit') OFFSET sqlc.arg('page_offset');

-- name: CreateExpense :one
INSERT INTO expenses (property_id, category, description, amount, spent_on) VALUES ($1, $2, $3, $4, $5) RETURNING id;

-- name: UpdateExpense :execrows
UPDATE expenses SET property_id = $2, category = $3, description = $4, amount = $5, spent_on = $6, updated_at = now() WHERE id = $1;

-- name: DeleteExpense :one
DELETE FROM expenses WHERE id = $1 RETURNING category;
