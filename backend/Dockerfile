# Tahap pertama membuat program, tahap kedua hanya berisi hasilnya. Image akhirnya
# kecil dan tidak punya shell, jadi lebih sedikit yang bisa disalahgunakan.
FROM golang:1.27.5-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /api ./cmd/api

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /api /api
ENTRYPOINT ["/api"]
