-- +goose Up
-- Gabungan unit, properti, fasilitas, dan status yang dihitung. Semua halaman
-- membaca status dari sini, jadi aturannya cukup ditulis satu kali.
CREATE VIEW unit_catalog AS
SELECT
    u.id,
    u.slug,
    u.name,
    u.description,
    u.monthly_price,
    u.size_m2,
    u.created_at,
    (CASE
        WHEN EXISTS (SELECT 1 FROM leases l WHERE l.unit_id = u.id AND l.is_active) THEN 'terisi'
        WHEN u.under_maintenance THEN 'perbaikan'
        ELSE 'tersedia'
    END)::text AS status,
    f.slugs AS facility_slugs,
    f.names AS facility_names,
    p.id AS property_id,
    p.slug AS property_slug,
    p.name AS property_name,
    p.type AS property_type,
    p.description AS property_description,
    p.occupant_policy,
    p.address,
    p.city,
    p.latitude,
    p.longitude,
    p.rules,
    p.is_published
FROM units u
JOIN properties p ON p.id = u.property_id
CROSS JOIN LATERAL (
    SELECT
        coalesce(array_agg(fa.slug ORDER BY fa.name), '{}')::text[] AS slugs,
        coalesce(array_agg(fa.name ORDER BY fa.name), '{}')::text[] AS names
    FROM unit_facilities uf
    JOIN facilities fa ON fa.id = uf.facility_id
    WHERE uf.unit_id = u.id
) f;

-- +goose Down
DROP VIEW unit_catalog;
