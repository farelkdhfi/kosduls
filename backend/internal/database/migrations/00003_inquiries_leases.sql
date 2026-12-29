-- +goose Up
CREATE TYPE inquiry_type AS ENUM ('survei', 'booking');
CREATE TYPE inquiry_status AS ENUM ('baru', 'diproses', 'diterima', 'ditolak');

-- Permintaan survei atau booking dari pengunjung yang belum punya akun.
CREATE TABLE inquiries (
    id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    unit_id        BIGINT         NOT NULL REFERENCES units (id) ON DELETE RESTRICT,
    type           inquiry_type   NOT NULL,
    status         inquiry_status NOT NULL DEFAULT 'baru',
    name           TEXT           NOT NULL CHECK (name <> ''),
    phone          TEXT           NOT NULL CHECK (phone <> ''),
    preferred_date DATE           NOT NULL,
    message        TEXT           NOT NULL DEFAULT '',
    owner_note     TEXT           NOT NULL DEFAULT '',
    created_at     TIMESTAMPTZ    NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ    NOT NULL DEFAULT now()
);

CREATE INDEX inquiries_status_created_at_idx ON inquiries (status, created_at DESC);
CREATE INDEX inquiries_unit_id_idx ON inquiries (unit_id);

-- monthly_rent disalin dari harga unit saat sewa dimulai. Kalau harga unit naik
-- nanti, sewa yang sedang berjalan tidak ikut berubah.
CREATE TABLE leases (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    unit_id      BIGINT      NOT NULL REFERENCES units (id) ON DELETE RESTRICT,
    tenant_id    BIGINT      NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    start_date   DATE        NOT NULL,
    end_date     DATE,
    monthly_rent BIGINT      NOT NULL CHECK (monthly_rent > 0),
    deposit      BIGINT      NOT NULL DEFAULT 0 CHECK (deposit >= 0),
    due_day      SMALLINT    NOT NULL CHECK (due_day BETWEEN 1 AND 28),
    is_active    BOOLEAN     NOT NULL DEFAULT TRUE,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (end_date IS NULL OR end_date >= start_date),
    CHECK (is_active OR end_date IS NOT NULL)
);

-- Database menolak dua sewa aktif di unit yang sama, walau dua permintaan
-- datang bersamaan.
CREATE UNIQUE INDEX leases_one_active_per_unit ON leases (unit_id) WHERE is_active;
CREATE INDEX leases_tenant_id_idx ON leases (tenant_id);

-- +goose Down
DROP TABLE leases;
DROP TABLE inquiries;
DROP TYPE inquiry_status;
DROP TYPE inquiry_type;
