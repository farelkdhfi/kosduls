-- +goose Up

-- Pengelompokan bebas dari pemilik, misalnya "Bangunan luar" atau "Dua kamar".
ALTER TABLE units ADD COLUMN category TEXT NOT NULL DEFAULT '';

-- Email kosong berarti penyewa hanya dicatat pemilik dan tidak punya akun.
DROP INDEX users_email_unique;
CREATE UNIQUE INDEX users_email_unique ON users (lower(email)) WHERE email <> '';
ALTER TABLE users ADD CONSTRAINT users_owner_needs_email CHECK (role <> 'owner' OR email <> '');

-- Sewa Rp0 berarti penghuni gratis. Jatuh tempo tanggal 29 sampai 31 memakai hari
-- terakhir di bulan yang lebih pendek.
ALTER TABLE leases
    DROP CONSTRAINT leases_monthly_rent_check,
    DROP CONSTRAINT leases_due_day_check,
    ADD CONSTRAINT leases_monthly_rent_check CHECK (monthly_rent >= 0),
    ADD CONSTRAINT leases_due_day_check CHECK (due_day BETWEEN 1 AND 31),
    -- Tagihan sewa otomatis dibuat mulai bulan ini.
    ADD COLUMN billing_start DATE CHECK (EXTRACT(DAY FROM billing_start) = 1);
UPDATE leases
SET billing_start = date_trunc('month', greatest(start_date, (created_at AT TIME ZONE 'Asia/Jakarta')::date)::timestamp)::date;
ALTER TABLE leases ALTER COLUMN billing_start SET NOT NULL;

ALTER TABLE settings
    DROP CONSTRAINT settings_default_due_day_check,
    ADD CONSTRAINT settings_default_due_day_check CHECK (default_due_day BETWEEN 1 AND 31);

-- Keterangan kosong berarti tagihan sewa bulanan. Selain itu, tagihan yang dibuat
-- pemilik, misalnya listrik atau tunggakan lama.
ALTER TABLE invoices ADD COLUMN description TEXT NOT NULL DEFAULT '';
ALTER TABLE invoices DROP CONSTRAINT invoices_lease_id_period_key;
CREATE UNIQUE INDEX invoices_one_rent_per_month ON invoices (lease_id, period) WHERE description = '';
CREATE INDEX invoices_lease_id_idx ON invoices (lease_id);

ALTER TABLE payments
    ADD COLUMN amount BIGINT CHECK (amount > 0),
    ADD COLUMN note   TEXT NOT NULL DEFAULT '',
    DROP CONSTRAINT payments_transfer_needs_proof;
UPDATE payments SET amount = i.amount FROM invoices i WHERE i.id = payments.invoice_id;
ALTER TABLE payments ALTER COLUMN amount SET NOT NULL;
DROP INDEX payments_one_open_per_invoice;
CREATE UNIQUE INDEX payments_one_pending_per_invoice ON payments (invoice_id) WHERE status = 'menunggu';
CREATE INDEX payments_paid_on_idx ON payments (paid_on) WHERE status = 'diterima';

-- Tagihan boleh dibayar beberapa kali, tapi jumlahnya tidak boleh melebihi
-- tagihannya. Baris tagihan dikunci dulu, jadi aturan ini tetap berlaku saat dua
-- pembayaran masuk bersamaan.
-- +goose StatementBegin
CREATE FUNCTION check_payment_fits_invoice() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    billed BIGINT;
    paid   BIGINT;
BEGIN
    SELECT i.amount INTO billed FROM invoices i WHERE i.id = NEW.invoice_id AND NOT i.is_cancelled FOR UPDATE;
    SELECT coalesce(sum(p.amount), 0) INTO paid
    FROM payments p WHERE p.invoice_id = NEW.invoice_id AND p.status = 'diterima' AND p.id <> NEW.id;
    IF billed IS NULL OR paid + NEW.amount > billed THEN
        RAISE EXCEPTION 'pembayaran melebihi sisa tagihan'
            USING ERRCODE = 'check_violation', CONSTRAINT = 'payments_fit_invoice';
    END IF;
    RETURN NEW;
END $$;
-- +goose StatementEnd
CREATE TRIGGER payments_fit_invoice BEFORE INSERT OR UPDATE OF status, amount ON payments
    FOR EACH ROW WHEN (NEW.status = 'diterima') EXECUTE FUNCTION check_payment_fits_invoice();

-- +goose StatementBegin
CREATE FUNCTION check_invoice_covers_payments() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    paid BIGINT;
BEGIN
    SELECT coalesce(sum(p.amount), 0) INTO paid FROM payments p WHERE p.invoice_id = NEW.id AND p.status = 'diterima';
    IF paid > NEW.amount OR (NEW.is_cancelled AND paid > 0) THEN
        RAISE EXCEPTION 'tagihan sudah dibayar sebagian'
            USING ERRCODE = 'check_violation', CONSTRAINT = 'invoices_cover_payments';
    END IF;
    RETURN NEW;
END $$;
-- +goose StatementEnd
CREATE TRIGGER invoices_cover_payments BEFORE UPDATE OF amount, is_cancelled ON invoices
    FOR EACH ROW EXECUTE FUNCTION check_invoice_covers_payments();

DROP VIEW invoice_overview;
CREATE VIEW invoice_overview AS
SELECT
    i.id, i.lease_id, i.period, i.description, i.amount, pay.paid,
    (CASE WHEN i.is_cancelled THEN 0 ELSE i.amount - pay.paid END)::bigint AS remaining,
    i.due_date,
    (CASE
        WHEN pay.paid >= i.amount THEN 'lunas'
        WHEN i.is_cancelled THEN 'dibatalkan'
        WHEN pay.pending THEN 'menunggu'
        WHEN i.due_date < (now() AT TIME ZONE 'Asia/Jakarta')::date THEN 'telat'
        WHEN pay.paid > 0 THEN 'sebagian'
        ELSE 'belum_bayar'
    END)::text AS status,
    t.id AS tenant_id, t.name AS tenant_name, t.phone AS tenant_phone, (t.email <> '')::boolean AS tenant_has_account,
    u.id AS unit_id, u.name AS unit_name, p.id AS property_id, p.name AS property_name, p.type AS property_type
FROM invoices i
JOIN leases l ON l.id = i.lease_id
JOIN users t ON t.id = l.tenant_id
JOIN units u ON u.id = l.unit_id
JOIN properties p ON p.id = u.property_id
CROSS JOIN LATERAL (
    SELECT coalesce(sum(x.amount) FILTER (WHERE x.status = 'diterima'), 0)::bigint AS paid,
           coalesce(bool_or(x.status = 'menunggu'), FALSE) AS pending
    FROM payments x WHERE x.invoice_id = i.id
) pay;

DROP VIEW unit_catalog;
CREATE VIEW unit_catalog AS
SELECT
    u.id,
    u.slug,
    u.name,
    u.category,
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
    p.is_published,
    u.under_maintenance,
    coalesce((
        SELECT ph.public_id FROM photos ph
        WHERE ph.unit_id = u.id OR ph.property_id = p.id
        ORDER BY (ph.unit_id IS NULL), ph.sort_order, ph.id
        LIMIT 1
    ), '')::text AS cover_public_id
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
-- Gagal kalau sudah ada data yang tidak dikenal versi lama, misalnya tagihan yang
-- dibayar dua kali atau penyewa gratis.
DROP VIEW unit_catalog;
DROP VIEW invoice_overview;
DROP TRIGGER invoices_cover_payments ON invoices;
DROP TRIGGER payments_fit_invoice ON payments;
DROP FUNCTION check_invoice_covers_payments();
DROP FUNCTION check_payment_fits_invoice();
DROP INDEX payments_paid_on_idx;
DROP INDEX payments_one_pending_per_invoice;
CREATE UNIQUE INDEX payments_one_open_per_invoice ON payments (invoice_id) WHERE status <> 'ditolak';
ALTER TABLE payments
    DROP COLUMN note,
    DROP COLUMN amount,
    ADD CONSTRAINT payments_transfer_needs_proof CHECK (method <> 'transfer' OR proof_public_id IS NOT NULL);
DROP INDEX invoices_lease_id_idx;
DROP INDEX invoices_one_rent_per_month;
ALTER TABLE invoices DROP COLUMN description, ADD CONSTRAINT invoices_lease_id_period_key UNIQUE (lease_id, period);
ALTER TABLE settings
    DROP CONSTRAINT settings_default_due_day_check,
    ADD CONSTRAINT settings_default_due_day_check CHECK (default_due_day BETWEEN 1 AND 28);
ALTER TABLE leases
    DROP COLUMN billing_start,
    DROP CONSTRAINT leases_monthly_rent_check,
    DROP CONSTRAINT leases_due_day_check,
    ADD CONSTRAINT leases_monthly_rent_check CHECK (monthly_rent > 0),
    ADD CONSTRAINT leases_due_day_check CHECK (due_day BETWEEN 1 AND 28);
ALTER TABLE users DROP CONSTRAINT users_owner_needs_email;
DROP INDEX users_email_unique;
CREATE UNIQUE INDEX users_email_unique ON users (lower(email));
ALTER TABLE units DROP COLUMN category;
CREATE VIEW invoice_overview AS
SELECT
    i.id, i.lease_id, i.period, i.amount, i.due_date,
    (CASE
        WHEN pay.status = 'diterima' THEN 'lunas'
        WHEN i.is_cancelled THEN 'dibatalkan'
        WHEN pay.status = 'menunggu' THEN 'menunggu'
        WHEN i.due_date < (now() AT TIME ZONE 'Asia/Jakarta')::date THEN 'telat'
        ELSE 'belum_bayar'
    END)::text AS status,
    -- Pembayaran yang menunggu atau diterima. 0 berarti belum ada.
    coalesce(pay.id, 0)::bigint AS open_payment_id,
    t.id AS tenant_id, t.name AS tenant_name, t.phone AS tenant_phone,
    u.name AS unit_name, p.name AS property_name
FROM invoices i
JOIN leases l ON l.id = i.lease_id
JOIN users t ON t.id = l.tenant_id
JOIN units u ON u.id = l.unit_id
JOIN properties p ON p.id = u.property_id
LEFT JOIN payments pay ON pay.invoice_id = i.id AND pay.status <> 'ditolak';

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
    p.is_published,
    u.under_maintenance,
    coalesce((
        SELECT ph.public_id FROM photos ph
        WHERE ph.unit_id = u.id OR ph.property_id = p.id
        ORDER BY (ph.unit_id IS NULL), ph.sort_order, ph.id
        LIMIT 1
    ), '')::text AS cover_public_id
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
