-- +goose Up
-- Gambar beranda yang diganti pemilik. Tempat yang tidak punya baris di sini
-- memakai ilustrasi bawaan.
CREATE TABLE site_images (
    slot       TEXT        PRIMARY KEY CONSTRAINT site_images_known_slot CHECK (slot IN ('utama', 'kos', 'kontrakan')),
    public_id  TEXT        NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- +goose Down
DROP TABLE site_images;
