package database

import (
	"context"
	"net/netip"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"kosduls/backend/internal/db"
)

func TestAuthQueries(t *testing.T) {
	pool := testPool(t)
	m, err := NewMigrator(pool)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := m.Up(t.Context()); err != nil {
		t.Fatal(err)
	}
	ctx := t.Context()
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback(context.Background())
	q := db.New(tx)
	must := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}

	user, err := q.CreateUser(ctx, db.CreateUserParams{Role: db.UserRoleOwner, Name: "Pemilik", Email: "Pemilik@contoh.id", PasswordHash: "lama", MustChangePassword: true})
	must(err)
	if found, err := q.GetUserByEmail(ctx, "pemilik@CONTOH.id"); err != nil || found.ID != user.ID {
		t.Fatalf("email beda huruf besar tidak ketemu: %v", err)
	}

	session := func(name string, age time.Duration) {
		must(q.CreateSession(ctx, db.CreateSessionParams{TokenHash: []byte(name), UserID: user.ID, ExpiresAt: pgtype.Timestamptz{Time: time.Now().Add(age), Valid: true}}))
	}
	active := func(name string) bool {
		_, err := q.GetSessionUser(ctx, []byte(name))
		if err != nil && err != pgx.ErrNoRows {
			t.Fatal(err)
		}
		return err == nil
	}
	session("berlaku", time.Hour)
	session("kedaluwarsa", -time.Hour)
	if !active("berlaku") || active("kedaluwarsa") || active("tidak-ada") {
		t.Error("masa berlaku sesi tidak dihormati")
	}

	_, err = tx.Exec(ctx, "UPDATE users SET is_active = FALSE")
	must(err)
	if active("berlaku") {
		t.Error("akun nonaktif masih bisa masuk")
	}
	_, err = tx.Exec(ctx, "UPDATE users SET is_active = TRUE")
	must(err)

	must(q.SetPassword(ctx, db.SetPasswordParams{UserID: user.ID, PasswordHash: "baru"}))
	changed, err := q.GetUserByEmail(ctx, user.Email)
	must(err)
	if changed.PasswordHash != "baru" || changed.MustChangePassword || active("berlaku") {
		t.Error("ganti password harus menyimpan hash baru dan mengeluarkan semua sesi")
	}

	home, office := netip.MustParseAddr("203.0.113.7"), netip.MustParseAddr("2001:db8::")
	add := func(email string, ip netip.Addr) {
		_, err := q.AddLoginAttempt(ctx, db.AddLoginAttemptParams{Email: email, Ip: ip})
		must(err)
	}
	add("a@contoh.id", home)
	_, err = tx.Exec(ctx, "UPDATE login_attempts SET created_at = now() - interval '16 minutes'")
	must(err)
	add("a@contoh.id", home)
	add("a@contoh.id", office)
	add("b@contoh.id", home)
	n, err := q.CountLoginAttempts(ctx, db.CountLoginAttemptsParams{Email: "a@contoh.id", Ip: home})
	must(err)
	if n != (db.CountLoginAttemptsRow{ByEmailAndIp: 1, ByIp: 2, ByEmail: 2}) {
		t.Errorf("hitungan salah: %+v", n)
	}
	must(q.DeleteExpiredAuthData(ctx))
}
