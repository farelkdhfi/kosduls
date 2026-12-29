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
		     l AS (INSERT INTO leases (unit_id, tenant_id, start_date, monthly_rent, due_day) SELECT n.id, u.id, '2027-01-01', 900000, 5 FROM n, u RETURNING id)
		INSERT INTO invoices (lease_id, period, amount, due_date) SELECT id, '2027-01-01', 900000, '2027-01-05' FROM l`
	const proof = `INSERT INTO payments (invoice_id, method, paid_on, proof_public_id, submitted_by)
		SELECT i.id, 'transfer', '2027-01-04', $1, u.id FROM invoices i, users u WHERE u.role = 'tenant'`

	tests := []struct {
		name, constraint string
		before           func(context.Context, pgx.Tx) error
		sql              string
		args             []any
	}{
		{name: "dua sewa aktif di satu unit", constraint: "leases_one_active_per_unit",
			sql: `INSERT INTO leases (unit_id, tenant_id, start_date, monthly_rent, due_day) SELECT unit_id, tenant_id, '2027-02-01', 900000, 5 FROM leases`},
		{name: "tagihan ganda di bulan yang sama", constraint: "invoices_lease_id_period_key",
			sql: `INSERT INTO invoices (lease_id, period, amount, due_date) SELECT lease_id, period, amount, due_date FROM invoices`},
		{name: "transfer tanpa bukti", constraint: "payments_transfer_needs_proof",
			sql: proof, args: []any{nil}},
		{name: "bukti kedua saat yang pertama masih menunggu", constraint: "payments_one_open_per_invoice",
			before: func(ctx context.Context, tx pgx.Tx) error { _, err := tx.Exec(ctx, proof, "bukti-1"); return err },
			sql:    proof, args: []any{"bukti-2"}},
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
