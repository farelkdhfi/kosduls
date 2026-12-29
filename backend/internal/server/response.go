package server

import (
	"context"
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"
)

// Semua error API berbentuk sama, supaya frontend cukup menangani satu format.
type errorBody struct {
	Error apiError `json:"error"`
}

type apiError struct {
	Code    string            `json:"code"`
	Message string            `json:"message"`
	Fields  map[string]string `json:"fields,omitempty"`
}

func respondError(c *gin.Context, status int, code, message string) {
	c.AbortWithStatusJSON(status, errorBody{apiError{Code: code, Message: message}})
}

func respondInvalid(c *gin.Context, fields map[string]string) {
	c.AbortWithStatusJSON(http.StatusUnprocessableEntity, errorBody{apiError{
		Code: "invalid_input", Message: "Ada isian yang perlu diperbaiki.", Fields: fields,
	}})
}

func respondPage(c *gin.Context, data any, page, perPage, total int64) {
	c.JSON(http.StatusOK, gin.H{
		"data": data,
		"meta": gin.H{"page": page, "per_page": perPage, "total": total},
	})
}

func respondData(c *gin.Context, status int, data any) {
	c.JSON(status, gin.H{"data": data})
}

// clientLeft menutup permintaan yang dibatalkan browser, misalnya karena
// pengunjung pindah halaman. Itu bukan kerusakan, jadi tidak dicatat sebagai
// error. Status 499 meniru kebiasaan nginx.
func clientLeft(c *gin.Context) bool {
	if !errors.Is(c.Request.Context().Err(), context.Canceled) {
		return false
	}
	c.AbortWithStatus(499)
	return true
}
