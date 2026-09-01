# Changelog

## Unreleased

### GraphQL
- Studio GraphQL sayfası (sorgu kutusu, introspection, örnekler, SDL, curl); şema cache tablo/kolon değişince düşer

### i18n
- DE/ES sözlükleri TR/EN ile aynı anahtar kümesi; Settings’te “kısmi” rozeti kalktı

### Plugin
- Plugin kodu `worker_threads` + vm; `PLUGIN_ENABLED=false` duruyor (çok kiracılı jail değil)

### Runtime
- Opsiyonel `DATABASE_URL` Postgres (Studio metadata + yayınlanmış satırlar). SQLite default. Codegen ZIP SQLite kalır.

### Yayın
- Yayınlanmış kolonda tip/NULL kayması REST API sayfasında recreate uyarısı olarak görünür; SQLite `ALTER COLUMN` uygulanmaz

### Medya
- Satır silinince paylaşımsız `media://` blob’ları diskten ve `files_meta`’dan kalkar (HTTP(S) URL’lere dokunulmaz)

### Operasyon
- `npm run doctor -- --init`: eksik `.env` kopyası, zayıf `API_KEY` / `DATA_KEY` üretimi
- Doctor: `DATA_KEY` kontrolü, yapılandırılmış port çakışması, dolu port uyarısı, `--strict`

## 0.9.1 — 2026-09-01

Yayınlanmış projelerde gerçek SQL tabloları; unpublished JSON yolu duruyor.

### Medya ve zengin metin
- Migration `019_files`, `media://` alanları, Studio ve admin-runtime medya bileşeni
- Rich text editör (HTML kolonları)

### REST runtime
- Swagger UI `GET /docs/:slug`, Postman v2.1 `GET /postman/:slug.json`
- Studio `GET /api/projects/:id/rest-api/postman.json`
- FK silme aksiyonları (`CASCADE` / `SET NULL` / `RESTRICT`) runtime ve Studio’da

### Yayın (2.0 çekirdek)
- REST enable = publish: şemadan SQLite `CREATE TABLE` (`pub_{slug}__{tablo}`), `rows_meta` kopyası
- Yayınlanmış projede Studio Rows ve `api-runtime` SQL okur/yazar (çift kaynak yok)
- Kolon ekleme `ALTER TABLE`; unpublish tabloları silmez
- Codegen ZIP aynı kolon DDL’ini kullanır (önek yok; ayrı dosya)

### Operasyon
- `npm run doctor` — port, `API_KEY`, data dizini
- `.gitignore`: `api-runtime/data/`, `*.db-shm` / `*.db-wal`

### Sürüm
- Kök sürüm 0.9.1 (1.0 değil — milyon satır / SaaS iddiası yok)

## 0.9.0 — 2026-08-30

Self-host ürünleşme.

### Kurulum
- `.env.example` (kök, backend, api-runtime, admin-runtime)
- `npm run dev` 6 süreç (`admin` prefix)
- `npm run start:all`, `start:admin`, `start:web`, `backup`
- PM2 `ecosystem.config.cjs`, Docker Compose + Dockerfile
- Self-host kılavuzu: admin-runtime, tek writer, yedek script

### Güvenlik
- CORS allowlist (`CORS_ORIGIN`)
- `/metrics` token veya production loopback
- `/health` `SELECT 1`
- Harici bağlantı parolaları AES-256-GCM (`DATA_KEY`)
- `PLUGIN_ENABLED`, UI sandbox uyarısı
- Plugin `afterRead` migration 018 CHECK

### Güvenilirlik
- `scripts/backup-sqlite.mjs` / `.sh`
- Production migration checksum fail

### Kalite
- CI: admin-core test, admin-runtime + cli build
- Kullanılmayan `sequelize` / `morgan` (canlı sunucu; codegen şablonu morgan kullanmaya devam eder)

### Sürüm
- Kök sürüm 0.9.0 (1.0.0 iddiası geri alındı)
- LICENSE, bu changelog, docs/RELEASE.md
