# GitHub Release (v0.9.0)

Self-host ürünleşme kapısı: kurulum, güvenlik varsayılanları, yedek, CI.

## Kurulum

- [docs/self-hosting.md](self-hosting.md) — PM2, nginx, Docker Compose, yedek/geri yükleme
- [docker-compose.yml](../docker-compose.yml) ve [Dockerfile](../Dockerfile)
- [ecosystem.config.cjs](../ecosystem.config.cjs)
- `npm run start:all` (build sonrası backend + runtime + admin + statik UI)
- `npm run backup` — SQLite tutarlı yedek

## Breaking / ops

- Production'da migration checksum uyuşmazlığı **fail** (süreç açılmaz)
- `CORS_ORIGIN` boş + `NODE_ENV=production` → CORS kapalı (nginx same-origin kullanın)
- `GET /metrics` production'da loopback veya `METRICS_TOKEN`
- `GET /health` artık `SELECT 1` (DB down → 503)

## Artefact

Kaynak tarball + bu not. Compose için: `API_KEY` / `DATA_KEY` / `CORS_ORIGIN` export edip `docker compose up --build`.
