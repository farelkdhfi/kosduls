-- +goose Up
CREATE TYPE payment_method AS ENUM ('transfer', 'tunai');
CREATE TYPE payment_status AS ENUM ('menunggu', 'diterima', 'ditolak');

-- Status tagihan (belum bayar, telat, lunas) dihitung dari due_date dan payments.
CREATE TABLE invoices (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    lease_id   BIGINT      NOT NULL REFERENCES leases (id) ON DELETE RESTRICT,
    period     DATE        NOT NULL CHECK (EXTRACT(DAY FROM period) = 1),
    amount     BIGINT      NOT NULL CHECK (amount > 0),
    due_date   DATE        NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- Pembuatan tagihan otomatis aman dijalankan berulang kali.
    UNIQUE (lease_id, period)
);

CREATE INDEX invoices_due_date_idx ON invoices (due_date);

-- Pembayaran terjadi di luar website. Tabel ini mencatat bukti transfer dari
-- penyewa atau pembayaran tunai yang dicatat pemilik.
CREATE TABLE payments (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    invoice_id      BIGINT         NOT NULL REFERENCES invoices (id) ON DELETE RESTRICT,
    method          payment_method NOT NULL,
    status          payment_status NOT NULL DEFAULT 'menunggu',
    paid_on         DATE           NOT NULL,
    proof_public_id TEXT,
    reject_reason   TEXT,
    receipt_number  TEXT           UNIQUE,
    submitted_by    BIGINT         NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    reviewed_by     BIGINT         REFERENCES users (id) ON DELETE RESTRICT,
    reviewed_at     TIMESTAMPTZ,
    created_at      TIMESTAMPTZ    NOT NULL DEFAULT now(),
    CONSTRAINT payments_transfer_needs_proof
        CHECK (method <> 'transfer' OR proof_public_id IS NOT NULL),
    CONSTRAINT payments_rejected_needs_reason
        CHECK (status <> 'ditolak' OR coalesce(reject_reason, '') <> ''),
    CONSTRAINT payments_accepted_needs_receipt
        CHECK (status <> 'diterima' OR receipt_number IS NOT NULL),
    CONSTRAINT payments_reviewed_needs_reviewer
        CHECK (status = 'menunggu' OR (reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL))
);

-- Satu tagihan hanya boleh punya satu pembayaran yang menunggu atau diterima.
-- Yang ditolak boleh banyak, karena penyewa bisa mengunggah ulang.
CREATE UNIQUE INDEX payments_one_open_per_invoice ON payments (invoice_id) WHERE status <> 'ditolak';
CREATE INDEX payments_invoice_id_idx ON payments (invoice_id);
CREATE INDEX payments_status_created_at_idx ON payments (status, created_at);

-- +goose Down
DROP TABLE payments;
DROP TABLE invoices;
DROP TYPE payment_status;
DROP TYPE payment_method;
