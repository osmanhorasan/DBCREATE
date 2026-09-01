# GitHub Release (v0.9.1)

Medya/rich text, runtime Swagger/Postman, FK aksiyonları, doctor; yayınlanmış projelerde gerçek SQLite tabloları.

## Kurulum

- [docs/self-hosting.md](self-hosting.md) — PM2, nginx, Docker Compose, yedek/geri yükleme
- [docker-compose.yml](../docker-compose.yml) ve [Dockerfile](../Dockerfile)
- [ecosystem.config.cjs](../ecosystem.config.cjs)
- `npm run start:all` (build sonrası backend + runtime + admin + statik UI)
- `npm run backup` — SQLite tutarlı yedek
- `npm run doctor` — port, `API_KEY`, data dizini

## Breaking / ops

- REST **enable** projeyi yayınlar: `pub_{slug}__{tablo}` oluşturulur, mevcut JSON satırlar kopyalanır. Bundan sonra Studio Rows ve `:3100` SQL kullanır.
- Unpublish (REST kapat) tabloları **silmez**; JSON yoluna dönmez.
- Production'da migration checksum uyuşmazlığı **fail** (süreç açılmaz)
- `CORS_ORIGIN` boş + `NODE_ENV=production` → CORS kapalı (nginx same-origin kullanın)
- `GET /metrics` production'da loopback veya `METRICS_TOKEN`
- `GET /health` artık `SELECT 1` (DB down → 503)

## Artefact

Kaynak tarball + bu not. Compose için: `API_KEY` / `DATA_KEY` / `CORS_ORIGIN` export edip `docker compose up --build`.
