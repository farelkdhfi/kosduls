-- name: ListPropertyPhotos :many
-- Semua foto properti beserta foto unit-unitnya.
SELECT ph.id, ph.property_id, ph.unit_id, ph.public_id
FROM photos ph
LEFT JOIN units u ON u.id = ph.unit_id
WHERE ph.property_id = sqlc.arg('property_id')::bigint OR u.property_id = sqlc.arg('property_id')::bigint
ORDER BY ph.sort_order, ph.id;

-- name: CountPropertyPhotos :one
-- Tidak ada baris berarti propertinya tidak ada.
SELECT count(ph.id) FROM properties p LEFT JOIN photos ph ON ph.property_id = p.id WHERE p.id = $1 GROUP BY p.id;

-- name: CountUnitPhotos :one
SELECT count(ph.id) FROM units u LEFT JOIN photos ph ON ph.unit_id = u.id WHERE u.id = $1 GROUP BY u.id;

-- name: AddPhoto :one
INSERT INTO photos (property_id, unit_id, public_id, sort_order)
VALUES (
    sqlc.narg('property_id'), sqlc.narg('unit_id'), sqlc.arg('public_id'),
    (SELECT coalesce(max(ph.sort_order), 0) + 1 FROM photos ph
     WHERE ph.property_id = sqlc.narg('property_id') OR ph.unit_id = sqlc.narg('unit_id'))
)
RETURNING id;

-- name: SetCoverPhoto :execrows
-- Foto sampul adalah foto dengan urutan terkecil.
UPDATE photos
SET sort_order = (
    SELECT min(o.sort_order) - 1 FROM photos o
    WHERE o.property_id = photos.property_id OR o.unit_id = photos.unit_id
)
WHERE photos.id = $1;

-- name: DeletePhoto :one
DELETE FROM photos WHERE id = $1 RETURNING public_id;

-- name: ListUnitPhotoIDs :many
SELECT public_id FROM photos WHERE unit_id = sqlc.arg('unit_id')::bigint;

-- name: ReplacePhoto :one
-- Urutannya tetap, jadi foto sampul tetap menjadi sampul. Menjawab file yang lama.
WITH old AS (SELECT p.id, p.public_id FROM photos p WHERE p.id = sqlc.arg('id') FOR UPDATE)
UPDATE photos SET public_id = sqlc.arg('public_id') FROM old WHERE photos.id = old.id
RETURNING old.public_id;

-- name: PhotoExists :one
SELECT EXISTS (SELECT 1 FROM photos WHERE id = $1);
