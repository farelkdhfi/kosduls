-- +goose Up
CREATE TYPE user_role AS ENUM ('owner', 'tenant');

CREATE TABLE users (
    id                   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    role                 user_role   NOT NULL,
    name                 TEXT        NOT NULL CHECK (name <> ''),
    email                TEXT        NOT NULL,
    phone                TEXT        NOT NULL DEFAULT '',
    password_hash        TEXT        NOT NULL,
    must_change_password BOOLEAN     NOT NULL DEFAULT FALSE,
    is_active            BOOLEAN     NOT NULL DEFAULT TRUE,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Email dianggap sama walau huruf besar/kecilnya beda.
CREATE UNIQUE INDEX users_email_unique ON users (lower(email));

-- Yang disimpan hash token, bukan token aslinya. Kalau database bocor,
-- isinya tidak bisa langsung dipakai untuk login.
CREATE TABLE sessions (
    token_hash BYTEA       PRIMARY KEY,
    user_id    BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX sessions_user_id_idx ON sessions (user_id);

-- +goose Down
DROP TABLE sessions;
DROP TABLE users;
DROP TYPE user_role;
