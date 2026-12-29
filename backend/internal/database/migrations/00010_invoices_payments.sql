-- +goose Up
ALTER TABLE settings
    ADD COLUMN bank_name           TEXT     NOT NULL DEFAULT '',
    ADD COLUMN bank_account_number TEXT     NOT NULL DEFAULT '',
    ADD COLUMN bank_account_name   TEXT     NOT NULL DEFAULT '',
    -- Tagihan muncul sekian hari sebelum jatuh tempo.
    ADD COLUMN invoice_lead_days   SMALLINT NOT NULL DEFAULT 7 CHECK (invoice_lead_days BETWEEN 0 AND 28);

ALTER TABLE invoices ADD COLUMN is_cancelled BOOLEAN NOT NULL DEFAULT FALSE;

-- Nomor kwitansi selalu berbeda, walau dua pembayaran diterima bersamaan.
CREATE SEQUENCE receipt_number_seq;

-- Status tagihan dihitung dari pembayaran dan tanggal, sama seperti status unit.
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

-- +goose Down
DROP VIEW invoice_overview;
DROP SEQUENCE receipt_number_seq;
ALTER TABLE invoices DROP COLUMN is_cancelled;
ALTER TABLE settings
    DROP COLUMN invoice_lead_days, DROP COLUMN bank_account_name,
    DROP COLUMN bank_account_number, DROP COLUMN bank_name;
