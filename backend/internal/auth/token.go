package auth

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
)

// NewToken membuat token sesi acak 256 bit. Token dikirim ke browser, sedangkan
// database hanya menyimpan hash-nya.
func NewToken() (token string, hash []byte) {
	b := make([]byte, 32)
	rand.Read(b)
	token = base64.RawURLEncoding.EncodeToString(b)
	return token, HashToken(token)
}

// HashToken cukup memakai SHA-256, tidak perlu Argon2 yang lambat, karena token
// acak 256 bit tidak mungkin ditebak seperti password buatan manusia.
func HashToken(token string) []byte {
	sum := sha256.Sum256([]byte(token))
	return sum[:]
}
