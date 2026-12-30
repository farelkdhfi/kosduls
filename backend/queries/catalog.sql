-- name: ListCatalog :many
-- Filter yang kosong (NULL) dilewati. total dihitung sebelum LIMIT.
SELECT
    slug, name, category, monthly_price, size_m2, status, facility_slugs, facility_names,
    property_slug, property_name, property_type, occupant_policy, city, latitude, longitude,
    cover_public_id,
    count(*) OVER () AS total
FROM unit_catalog
WHERE is_published
  AND (sqlc.narg('search')::text IS NULL
       OR strpos(lower(concat_ws(' ', name, category, property_name, address, city)), lower(sqlc.narg('search'))) > 0)
  AND (sqlc.narg('property_type')::property_type IS NULL OR property_type = sqlc.narg('property_type'))
  AND (sqlc.narg('occupant_policy')::occupant_policy IS NULL OR occupant_policy = sqlc.narg('occupant_policy'))
  AND (sqlc.narg('min_price')::bigint IS NULL OR monthly_price >= sqlc.narg('min_price'))
  AND (sqlc.narg('max_price')::bigint IS NULL OR monthly_price <= sqlc.narg('max_price'))
  AND facility_slugs @> sqlc.arg('facilities')::text[]
  AND (NOT sqlc.arg('only_available')::boolean OR status = 'tersedia')
ORDER BY
    CASE WHEN sqlc.arg('sort')::text = 'price_asc' THEN monthly_price END ASC,
    CASE WHEN sqlc.arg('sort')::text = 'price_desc' THEN monthly_price END DESC,
    created_at DESC,
    id DESC
LIMIT sqlc.arg('page_limit') OFFSET sqlc.arg('page_offset');

-- name: GetCatalogUnit :one
SELECT * FROM unit_catalog
WHERE slug = $1 AND is_published;

-- name: ListGallery :many
-- Foto unit tampil lebih dulu, lalu foto area bersama milik propertinya.
SELECT public_id FROM photos
WHERE unit_id = sqlc.arg('unit_id')::bigint OR property_id = sqlc.arg('property_id')::bigint
ORDER BY (unit_id IS NULL), sort_order, id;
