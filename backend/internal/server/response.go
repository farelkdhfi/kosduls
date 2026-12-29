package server

import (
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

func respondData(c *gin.Context, status int, data any) {
	c.JSON(status, gin.H{"data": data})
}
