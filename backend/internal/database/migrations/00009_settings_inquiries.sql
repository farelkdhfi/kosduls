-- +goose Up
-- Pengaturan yang diisi pemilik. Kolom id hanya boleh TRUE, jadi tabel ini
-- tidak mungkin berisi lebih dari satu baris.
CREATE TABLE settings (
    id              BOOLEAN     PRIMARY KEY DEFAULT TRUE CHECK (id),
    whatsapp        TEXT        NOT NULL DEFAULT '',
    -- NULL berarti jatuh tempo mengikuti tanggal masuk penyewa.
    default_due_day SMALLINT    CHECK (default_due_day BETWEEN 1 AND 28),
    default_deposit BIGINT      NOT NULL DEFAULT 0 CHECK (default_deposit >= 0),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO settings DEFAULT VALUES;

-- Dipakai untuk membatasi kiriman beruntun. Tidak pernah ditampilkan.
ALTER TABLE inquiries ADD COLUMN sender_ip INET;
CREATE INDEX inquiries_sender_ip_idx ON inquiries (sender_ip, created_at);

-- Tombol yang tertekan dua kali tidak membuat dua permintaan.
CREATE UNIQUE INDEX inquiries_one_open_per_phone ON inquiries (unit_id, type, phone)
    WHERE status IN ('baru', 'diproses');

-- +goose Down
DROP INDEX inquiries_one_open_per_phone;
DROP INDEX inquiries_sender_ip_idx;
ALTER TABLE inquiries DROP COLUMN sender_ip;
DROP TABLE settings;
