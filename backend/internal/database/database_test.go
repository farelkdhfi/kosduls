package database

import (
	"context"
	"errors"
	"os"
	"testing"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Tes ini MENGHAPUS isi database, jadi hanya jalan kalau TEST_DATABASE_URL diisi.
// Jangan arahkan ke database asli.
func testPool(t *testing.T) *pgxpool.Pool {
	t.Helper()
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL kosong")
	}
	pool, err := Connect(t.Context(), url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	return pool
}

func TestMigrationsUpAndDown(t *testing.T) {
	pool := testPool(t)
	m, err := NewMigrator(pool)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := m.DownTo(t.Context(), 0); err != nil {
		t.Fatalf("down awal: %v", err)
	}
	if _, err := m.Up(t.Context()); err != nil {
		t.Fatalf("up: %v", err)
	}
	if _, err := m.DownTo(t.Context(), 0); err != nil {
		t.Fatalf("down: %v", err)
	}
	if _, err := m.Up(t.Context()); err != nil {
		t.Fatalf("up kedua: %v", err)
	}
}

// Data dari versi sebelumnya harus tetap benar setelah migrasi.
func TestFlexibleBillingKeepsOldData(t *testing.T) {
	pool := testPool(t)
	ctx := t.Context()
	m, err := NewMigrator(pool)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := m.DownTo(ctx, 0); err != nil {
		t.Fatal(err)
	}
	if _, err := m.UpTo(ctx, 10); err != nil {
		t.Fatal(err)
	}
	_, err = pool.Exec(ctx, `
		INSERT INTO users (role, name, email, password_hash) VALUES ('owner', 'Pemilik', 'o@example.com', 'x'), ('tenant', 'Penyewa', 't@example.com', 'x');
		INSERT INTO properties (slug, type, name, address, city) VALUES ('kos-a', 'kos', 'Kos A', 'Jl. A', 'Kota A');
		INSERT INTO units (property_id, slug, name, monthly_price) SELECT id, 'kos-a-1', 'Kamar 1', 900000 FROM properties;
		INSERT INTO leases (unit_id, tenant_id, start_date, monthly_rent, due_day, created_at)
			SELECT n.id, u.id, '2024-03-10', 900000, 5, '2027-01-31 20:00+00' FROM units n, users u WHERE u.role = 'tenant';
		INSERT INTO invoices (lease_id, period, amount, due_date) SELECT id, '2027-02-01', 900000, '2027-02-05' FROM leases;
		INSERT INTO payments (invoice_id, method, status, paid_on, submitted_by, reviewed_by, reviewed_at, receipt_number)
			SELECT i.id, 'tunai', 'diterima', '2027-02-04', u.id, u.id, now(), 'KWT-2027-00001' FROM invoices i, users u WHERE u.role = 'owner'`)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := m.Up(ctx); err != nil {
		t.Fatal(err)
	}
	var billingStart, status string
	var paid, remaining int64
	err = pool.QueryRow(ctx, "SELECT l.billing_start::text, o.status, o.paid, o.remaining FROM leases l JOIN invoice_overview o ON o.lease_id = l.id").Scan(&billingStart, &status, &paid, &remaining)
	if err != nil {
		t.Fatal(err)
	}
	// 31 Januari pukul 20.00 UTC sudah 1 Februari di WIB.
	if billingStart != "2027-02-01" || status != "lunas" || paid != 900000 || remaining != 0 {
		t.Errorf("mulai ditagih %s, status %s, dibayar %d, sisa %d", billingStart, status, paid, remaining)
	}
	if _, err := m.DownTo(ctx, 0); err != nil {
		t.Fatalf("down dengan data: %v", err)
	}
}

func TestBusinessRules(t *testing.T) {
	pool := testPool(t)
	m, err := NewMigrator(pool)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := m.Up(t.Context()); err != nil {
		t.Fatal(err)
	}

	const setup = `
		WITH o AS (INSERT INTO users (role, name, email, password_hash) VALUES ('owner', 'Pemilik', 'o@example.com', 'x')),
		     u AS (INSERT INTO users (role, name, email, password_hash) VALUES ('tenant', 'Penyewa', 't@example.com', 'x') RETURNING id),
		     p AS (INSERT INTO properties (slug, type, name, address, city) VALUES ('kos-a', 'kos', 'Kos A', 'Jl. A', 'Kota A') RETURNING id),
		     n AS (INSERT INTO units (property_id, slug, name, monthly_price) SELECT id, 'kos-a-1', 'Kamar 1', 900000 FROM p RETURNING id),
		     l AS (INSERT INTO leases (unit_id, tenant_id, start_date, monthly_rent, due_day, billing_start) SELECT n.id, u.id, '2027-01-01', 900000, 5, '2027-01-01' FROM n, u RETURNING id)
		INSERT INTO invoices (lease_id, period, amount, due_date) SELECT id, '2027-01-01', 900000, '2027-01-05' FROM l`
	const proof = `INSERT INTO payments (invoice_id, method, amount, paid_on, proof_public_id, submitted_by)
		SELECT i.id, 'transfer', 900000, '2027-01-04', $1, u.id FROM invoices i, users u WHERE u.role = 'tenant'`

	const accepted = `INSERT INTO payments (invoice_id, method, amount, status, paid_on, submitted_by, reviewed_by, reviewed_at, receipt_number)
		SELECT i.id, 'tunai', $1::bigint, 'diterima', '2027-01-04', u.id, u.id, now(), 'KWT-' || $1::bigint FROM invoices i, users u WHERE u.role = 'owner'`

	tests := []struct {
		name, constraint string
		before           func(context.Context, pgx.Tx) error
		sql              string
		args             []any
	}{
		{name: "dua sewa aktif di satu unit", constraint: "leases_one_active_per_unit",
			sql: `INSERT INTO leases (unit_id, tenant_id, start_date, monthly_rent, due_day, billing_start) SELECT unit_id, tenant_id, '2027-02-01', 900000, 5, '2027-02-01' FROM leases`},
		{name: "tagihan ganda di bulan yang sama", constraint: "invoices_one_rent_per_month",
			sql: `INSERT INTO invoices (lease_id, period, amount, due_date) SELECT lease_id, period, amount, due_date FROM invoices`},
		{name: "pembayaran melebihi tagihan", constraint: "payments_fit_invoice",
			before: func(ctx context.Context, tx pgx.Tx) error { _, err := tx.Exec(ctx, accepted, 500000); return err },
			sql:    accepted, args: []any{400001}},
		{name: "membatalkan tagihan yang sudah dibayar sebagian", constraint: "invoices_cover_payments",
			before: func(ctx context.Context, tx pgx.Tx) error { _, err := tx.Exec(ctx, accepted, 1); return err },
			sql:    `UPDATE invoices SET is_cancelled = TRUE`},
		{name: "pemilik tanpa email", constraint: "users_owner_needs_email",
			sql: `INSERT INTO users (role, name, email, password_hash) VALUES ('owner', 'Lain', '', 'x')`},
		{name: "bukti kedua saat yang pertama masih menunggu", constraint: "payments_one_pending_per_invoice",
			before: func(ctx context.Context, tx pgx.Tx) error { _, err := tx.Exec(ctx, proof, "bukti-1"); return err },
			sql:    proof, args: []any{"bukti-2"}},
		{name: "tempat gambar yang tidak dikenal", constraint: "site_images_known_slot",
			sql: `INSERT INTO site_images (slot, public_id) VALUES ('logo', 'x')`},
		{name: "email sama beda huruf besar", constraint: "users_email_unique",
			sql: `INSERT INTO users (role, name, email, password_hash) VALUES ('tenant', 'Lain', 'T@Example.com', 'x')`},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			ctx := t.Context()
			tx, err := pool.Begin(ctx)
			if err != nil {
				t.Fatal(err)
			}
			defer tx.Rollback(context.Background())
			if _, err := tx.Exec(ctx, setup); err != nil {
				t.Fatalf("setup: %v", err)
			}
			if tt.before != nil {
				if err := tt.before(ctx, tx); err != nil {
					t.Fatalf("before: %v", err)
				}
			}
			_, err = tx.Exec(ctx, tt.sql, tt.args...)
			var pgErr *pgconn.PgError
			if !errors.As(err, &pgErr) || pgErr.ConstraintName != tt.constraint {
				t.Fatalf("err = %v, seharusnya ditolak oleh %s", err, tt.constraint)
			}
		})
	}
}
