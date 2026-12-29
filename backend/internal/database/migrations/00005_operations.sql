-- +goose Up
CREATE TYPE complaint_status AS ENUM ('baru', 'dikerjakan', 'selesai');

CREATE TABLE complaints (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    lease_id        BIGINT           NOT NULL REFERENCES leases (id) ON DELETE RESTRICT,
    title           TEXT             NOT NULL CHECK (title <> ''),
    description     TEXT             NOT NULL,
    photo_public_id TEXT,
    status          complaint_status NOT NULL DEFAULT 'baru',
    owner_note      TEXT             NOT NULL DEFAULT '',
    created_at      TIMESTAMPTZ      NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ      NOT NULL DEFAULT now()
);

CREATE INDEX complaints_status_created_at_idx ON complaints (status, created_at DESC);
CREATE INDEX complaints_lease_id_idx ON complaints (lease_id);

CREATE TABLE expenses (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    property_id BIGINT      REFERENCES properties (id) ON DELETE RESTRICT,
    category    TEXT        NOT NULL CHECK (category <> ''),
    description TEXT        NOT NULL DEFAULT '',
    amount      BIGINT      NOT NULL CHECK (amount > 0),
    spent_on    DATE        NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX expenses_spent_on_idx ON expenses (spent_on);
CREATE INDEX expenses_property_id_idx ON expenses (property_id);

-- actor_id boleh kosong untuk aksi sistem, misalnya tagihan otomatis.
CREATE TABLE activity_logs (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    actor_id    BIGINT      REFERENCES users (id) ON DELETE SET NULL,
    action      TEXT        NOT NULL,
    entity_type TEXT        NOT NULL,
    entity_id   BIGINT,
    details     JSONB       NOT NULL DEFAULT '{}',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX activity_logs_created_at_idx ON activity_logs (created_at DESC);

-- +goose Down
DROP TABLE activity_logs;
DROP TABLE expenses;
DROP TABLE complaints;
DROP TYPE complaint_status;
