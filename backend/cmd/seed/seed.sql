-- Data contoh untuk development. Semua nama, alamat, dan titik peta di sini karangan.
INSERT INTO properties (slug, type, name, description, occupant_policy, address, city, latitude, longitude, rules, is_published) VALUES
    ('kos-contoh-melati', 'kos', 'Kos Contoh Melati', 'Kos dua lantai dengan halaman parkir dan dapur bersama.', 'putri',
     'Jl. Contoh Melati No. 1', 'Tasikmalaya', -7.3365, 108.2200,
     ARRAY['Tamu menginap harus lapor pemilik', 'Gerbang ditutup pukul 22.00', 'Tidak merokok di dalam kamar'], TRUE),
    ('kos-contoh-cemara', 'kos', 'Kos Contoh Cemara', 'Kos dekat jalan utama. Setiap kamar menghadap ke luar.', 'putra',
     'Jl. Contoh Cemara No. 2', 'Tasikmalaya', -7.3480, 108.2235,
     ARRAY['Tamu paling malam pukul 21.00', 'Jaga kebersihan dapur bersama'], TRUE),
    ('kontrakan-contoh-anggrek', 'kontrakan', 'Kontrakan Contoh Anggrek', 'Deretan rumah satu lantai dengan teras dan tempat jemur.', 'campur',
     'Jl. Contoh Anggrek No. 3', 'Tasikmalaya', -7.3270, 108.2320,
     ARRAY['Sewa minimal enam bulan', 'Pasutri membawa fotokopi buku nikah'], TRUE),
    ('kos-contoh-belum-tampil', 'kos', 'Kos Contoh Belum Tampil', 'Dipakai untuk memastikan properti yang belum dipublikasikan tidak muncul.', 'campur',
     'Jl. Contoh No. 4', 'Tasikmalaya', NULL, NULL, '{}', FALSE);

INSERT INTO units (property_id, slug, name, description, monthly_price, size_m2, under_maintenance, created_at)
SELECT p.id, u.slug, u.name, u.description, u.price, u.size, u.maintenance, now() - u.age
FROM (VALUES
    ('kos-contoh-melati', 'kos-contoh-melati-kamar-1', 'Kamar 1', 'Kamar lantai satu, dekat dapur bersama.', 750000, 9, FALSE, interval '9 days'),
    ('kos-contoh-melati', 'kos-contoh-melati-kamar-2', 'Kamar 2', 'Kamar lantai satu dengan jendela ke halaman.', 850000, 12, FALSE, interval '8 days'),
    ('kos-contoh-melati', 'kos-contoh-melati-kamar-5', 'Kamar 5', 'Kamar pojok lantai dua, paling terang di pagi hari.', 1100000, 14, FALSE, interval '7 days'),
    ('kos-contoh-melati', 'kos-contoh-melati-kamar-6', 'Kamar 6', 'Sedang dicat ulang.', 950000, 12, TRUE, interval '6 days'),
    ('kos-contoh-cemara', 'kos-contoh-cemara-kamar-a1', 'Kamar A1', 'Kamar standar dengan kasur dan lemari.', 600000, 9, FALSE, interval '5 days'),
    ('kos-contoh-cemara', 'kos-contoh-cemara-kamar-a2', 'Kamar A2', 'Kamar standar dengan meja belajar.', 650000, 9, FALSE, interval '4 days'),
    ('kos-contoh-cemara', 'kos-contoh-cemara-kamar-b1', 'Kamar B1', 'Kamar lebih luas dengan kamar mandi di dalam.', 1250000, 16, FALSE, interval '3 days'),
    ('kontrakan-contoh-anggrek', 'kontrakan-contoh-anggrek-rumah-1', 'Rumah 1', 'Dua kamar tidur, satu kamar mandi, dan teras depan.', 1800000, 45, FALSE, interval '2 days'),
    ('kontrakan-contoh-anggrek', 'kontrakan-contoh-anggrek-rumah-2', 'Rumah 2', 'Tiga kamar tidur dengan garasi untuk satu mobil.', 2500000, 60, FALSE, interval '1 day'),
    ('kos-contoh-belum-tampil', 'kos-contoh-belum-tampil-kamar-1', 'Kamar 1', '', 500000, 9, FALSE, interval '1 hour')
) AS u (property, slug, name, description, price, size, maintenance, age)
JOIN properties p ON p.slug = u.property;

INSERT INTO unit_facilities (unit_id, facility_id)
SELECT u.id, f.id
FROM (VALUES
    ('kos-contoh-melati-kamar-1', ARRAY['kasur', 'lemari', 'wifi', 'dapur', 'parkir-motor']),
    ('kos-contoh-melati-kamar-2', ARRAY['kasur', 'lemari', 'meja-belajar', 'wifi', 'dapur', 'parkir-motor']),
    ('kos-contoh-melati-kamar-5', ARRAY['ac', 'kamar-mandi-dalam', 'kasur', 'lemari', 'meja-belajar', 'wifi', 'dapur', 'parkir-motor']),
    ('kos-contoh-melati-kamar-6', ARRAY['ac', 'kasur', 'lemari', 'wifi', 'dapur', 'parkir-motor']),
    ('kos-contoh-cemara-kamar-a1', ARRAY['kasur', 'lemari', 'listrik-termasuk', 'parkir-motor']),
    ('kos-contoh-cemara-kamar-a2', ARRAY['kasur', 'lemari', 'meja-belajar', 'listrik-termasuk', 'parkir-motor']),
    ('kos-contoh-cemara-kamar-b1', ARRAY['ac', 'air-panas', 'kamar-mandi-dalam', 'kasur', 'lemari', 'meja-belajar', 'wifi', 'parkir-motor', 'parkir-mobil']),
    ('kontrakan-contoh-anggrek-rumah-1', ARRAY['dapur', 'kamar-mandi-dalam', 'parkir-motor']),
    ('kontrakan-contoh-anggrek-rumah-2', ARRAY['dapur', 'kamar-mandi-dalam', 'parkir-motor', 'parkir-mobil'])
) AS s (unit, facilities)
JOIN units u ON u.slug = s.unit
JOIN facilities f ON f.slug = ANY (s.facilities);

-- Satu kamar dibuat terisi. Tanda '!' bukan hash yang sah, jadi akun ini tidak bisa dipakai login.
WITH tenant AS (
    INSERT INTO users (role, name, email, password_hash)
    VALUES ('tenant', 'Penyewa Contoh', 'penyewa@contoh.invalid', '!')
    RETURNING id
)
INSERT INTO leases (unit_id, tenant_id, start_date, monthly_rent, due_day, billing_start)
SELECT u.id, tenant.id, current_date, u.monthly_price, 5, date_trunc('month', now())::date
FROM units u, tenant
WHERE u.slug = 'kos-contoh-melati-kamar-2';
