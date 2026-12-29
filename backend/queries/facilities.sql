-- name: ListFacilities :many
SELECT id, slug, name
FROM facilities
ORDER BY name;
