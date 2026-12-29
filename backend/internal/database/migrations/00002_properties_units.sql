-- +goose Up
CREATE TYPE property_type AS ENUM ('kos', 'kontrakan');
CREATE TYPE occupant_policy AS ENUM ('putra', 'putri', 'campur');

CREATE TABLE properties (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    slug            TEXT            NOT NULL UNIQUE,
    type            property_type   NOT NULL,
    name            TEXT            NOT NULL CHECK (name <> ''),
    description     TEXT            NOT NULL DEFAULT '',
    occupant_policy occupant_policy NOT NULL DEFAULT 'campur',
    address         TEXT            NOT NULL,
    city            TEXT            NOT NULL,
    latitude        DOUBLE PRECISION CHECK (latitude BETWEEN -90 AND 90),
    longitude       DOUBLE PRECISION CHECK (longitude BETWEEN -180 AND 180),
    rules           TEXT[]          NOT NULL DEFAULT '{}',
    is_published    BOOLEAN         NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ     NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ     NOT NULL DEFAULT now(),
    CHECK ((latitude IS NULL) = (longitude IS NULL))
);

-- Satu unit = satu kamar kos atau satu rumah kontrakan.
-- Status "terisi" sengaja tidak disimpan di sini. Status itu dihitung dari
-- sewa yang masih aktif, supaya tidak ada dua data yang bisa saling berbeda.
CREATE TABLE units (
    id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    property_id       BIGINT      NOT NULL REFERENCES properties (id) ON DELETE RESTRICT,
    slug              TEXT        NOT NULL UNIQUE,
    name              TEXT        NOT NULL CHECK (name <> ''),
    description       TEXT        NOT NULL DEFAULT '',
    monthly_price     BIGINT      NOT NULL CHECK (monthly_price > 0),
    size_m2           INTEGER     CHECK (size_m2 > 0),
    under_maintenance BOOLEAN     NOT NULL DEFAULT FALSE,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (property_id, name)
);

CREATE INDEX units_monthly_price_idx ON units (monthly_price);

CREATE TABLE facilities (
    id   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL
);

CREATE TABLE unit_facilities (
    unit_id     BIGINT NOT NULL REFERENCES units (id) ON DELETE CASCADE,
    facility_id BIGINT NOT NULL REFERENCES facilities (id) ON DELETE CASCADE,
    PRIMARY KEY (unit_id, facility_id)
);

CREATE INDEX unit_facilities_facility_id_idx ON unit_facilities (facility_id);

-- Foto milik properti (tampak depan, area bersama) atau milik unit, tidak keduanya.
CREATE TABLE photos (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    property_id BIGINT      REFERENCES properties (id) ON DELETE CASCADE,
    unit_id     BIGINT      REFERENCES units (id) ON DELETE CASCADE,
    public_id   TEXT        NOT NULL UNIQUE,
    alt_text    TEXT        NOT NULL DEFAULT '',
    sort_order  INTEGER     NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (num_nonnulls(property_id, unit_id) = 1)
);

CREATE INDEX photos_property_id_idx ON photos (property_id, sort_order);
CREATE INDEX photos_unit_id_idx ON photos (unit_id, sort_order);

INSERT INTO facilities (slug, name) VALUES
    ('ac', 'AC'),
    ('air-panas', 'Air panas'),
    ('dapur', 'Dapur'),
    ('kamar-mandi-dalam', 'Kamar mandi dalam'),
    ('kasur', 'Kasur'),
    ('lemari', 'Lemari'),
    ('listrik-termasuk', 'Listrik termasuk'),
    ('meja-belajar', 'Meja belajar'),
    ('parkir-mobil', 'Parkir mobil'),
    ('parkir-motor', 'Parkir motor'),
    ('wifi', 'Wi-Fi');

-- +goose Down
DROP TABLE photos;
DROP TABLE unit_facilities;
DROP TABLE facilities;
DROP TABLE units;
DROP TABLE properties;
DROP TYPE occupant_policy;
DROP TYPE property_type;
