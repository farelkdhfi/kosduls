// Command user mengelola akun dari terminal. Akun pemilik hanya bisa dibuat dari
// sini, jadi tidak ada halaman pendaftaran yang bisa disalahgunakan.
//
//	go run ./cmd/user create-owner     buat akun pemilik
//	go run ./cmd/user create-tenant    buat akun penyewa untuk percobaan
//	go run ./cmd/user reset-password   ganti password akun yang lupa
package main

import (
	"bufio"
	"context"
	"errors"
	"fmt"
	"io"
	"net/mail"
	"os"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/joho/godotenv"
	"golang.org/x/term"

	"kosduls/backend/internal/auth"
	"kosduls/backend/internal/config"
	"kosduls/backend/internal/database"
	"kosduls/backend/internal/db"
)

func main() {
	if err := run(context.Background(), os.Args[1:]); err != nil {
		fmt.Fprintln(os.Stderr, "gagal:", err)
		os.Exit(1)
	}
}

func run(ctx context.Context, args []string) error {
	if len(args) != 1 {
		return errors.New("pakai salah satu: create-owner, create-tenant, reset-password")
	}
	_ = godotenv.Load()
	cfg, err := config.Load()
	if err != nil {
		return err
	}
	pool, err := database.Connect(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer pool.Close()
	q, in := db.New(pool), prompter{bufio.NewReader(os.Stdin)}

	switch args[0] {
	case "create-owner":
		return create(ctx, q, in, db.UserRoleOwner)
	case "create-tenant":
		return create(ctx, q, in, db.UserRoleTenant)
	case "reset-password":
		return reset(ctx, q, in)
	default:
		return fmt.Errorf("perintah %q tidak dikenal, pakai: create-owner, create-tenant, reset-password", args[0])
	}
}

func create(ctx context.Context, q *db.Queries, in prompter, role db.UserRole) error {
	name, err := in.line("Nama")
	if err != nil {
		return err
	}
	if name == "" {
		return errors.New("nama belum diisi")
	}
	email, err := in.email()
	if err != nil {
		return err
	}
	password, err := in.newPassword()
	if err != nil {
		return err
	}
	// Password penyewa dibuatkan orang lain, jadi wajib diganti saat pertama masuk.
	_, err = q.CreateUser(ctx, db.CreateUserParams{
		Role: role, Name: name, Email: email, PasswordHash: auth.HashPassword(password), MustChangePassword: role == db.UserRoleTenant,
	})
	if pgErr := (*pgconn.PgError)(nil); errors.As(err, &pgErr) && pgErr.ConstraintName == "users_email_unique" {
		return errors.New("email itu sudah punya akun. Kalau lupa password, pakai reset-password")
	}
	if err != nil {
		return err
	}
	fmt.Println("akun sudah dibuat:", email)
	return nil
}

func reset(ctx context.Context, q *db.Queries, in prompter) error {
	email, err := in.email()
	if err != nil {
		return err
	}
	user, err := q.GetUserByEmail(ctx, email)
	if errors.Is(err, pgx.ErrNoRows) {
		return errors.New("tidak ada akun dengan email itu")
	}
	if err != nil {
		return err
	}
	password, err := in.newPassword()
	if err != nil {
		return err
	}
	err = q.SetPassword(ctx, db.SetPasswordParams{
		UserID: user.ID, PasswordHash: auth.HashPassword(password), MustChangePassword: user.Role == db.UserRoleTenant,
	})
	if err != nil {
		return err
	}
	fmt.Println("password sudah diganti dan semua perangkat dikeluarkan:", email)
	return nil
}

type prompter struct{ r *bufio.Reader }

func (p prompter) line(label string) (string, error) {
	fmt.Print(label + ": ")
	text, err := p.r.ReadString('\n')
	if err != nil && !(errors.Is(err, io.EOF) && text != "") {
		return "", err
	}
	return strings.TrimSpace(text), nil
}

func (p prompter) email() (string, error) {
	text, err := p.line("Email")
	if err != nil {
		return "", err
	}
	email := strings.ToLower(text)
	if addr, err := mail.ParseAddress(email); err != nil || addr.Address != email {
		return "", errors.New("alamat email tidak lengkap")
	}
	return email, nil
}

func (p prompter) newPassword() (string, error) {
	first, err := p.secret(fmt.Sprintf("Password (minimal %d karakter, tidak tampil saat diketik)", auth.MinPasswordLength))
	if err != nil {
		return "", err
	}
	if problem := auth.PasswordProblem(first); problem != "" {
		return "", errors.New(problem)
	}
	second, err := p.secret("Ulangi password")
	if err != nil {
		return "", err
	}
	if first != second {
		return "", errors.New("kedua password tidak sama")
	}
	return first, nil
}

func (p prompter) secret(label string) (string, error) {
	fd := int(os.Stdin.Fd())
	if !term.IsTerminal(fd) {
		return p.line(label)
	}
	fmt.Print(label + ": ")
	b, err := term.ReadPassword(fd)
	fmt.Println()
	return string(b), err
}
