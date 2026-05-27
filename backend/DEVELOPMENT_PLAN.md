# Backend Geliştirme İş Planı — DBCreate Studio

## 1. KISA VADE (Performans & Kalite)

### 1.1 Keyset Pagination — ✅ TAMAMLANDI
- `GET /api/projects/:pid/tables/:tid/rows`'a `cursor` parametresi eklendi
- `POST /api/projects/:pid/tables/:tid/rows/search`'a `cursor` desteği
- `nextCursor` response alanı (base64url-encoded JSON)
- `total: null` keyset modunda COUNT sorgusu atlanır
- Geri uyumlu: `offset` parametresi çalışmaya devam eder
- Sıralama (`sortBy`/`sortDir`) ile keyset uyumlu
- 7 test ile doğrulandı (sayfalama, sıralama, search endpoint, invalid cursor, last page)

### 1.2 SQLite WAL Modu + Performans — ✅ TAMAMLANDI
- `backend/src/db/sqlite.ts` + `api-runtime/src/db.ts`: 
  - `PRAGMA journal_mode = WAL` — concurrent okuma/yazma
  - `PRAGMA cache_size = -8000` — 8MB sayfa önbelleği
  - `PRAGMA busy_timeout = 5000` — 5sn bekleme zaman aşımı
- Sıfır regresyon, 99/99 test geçti

### 1.3 Test Kapsamını Genişletme — ✅ TAMAMLANDI
- `tests/export-edge-cases.test.ts`: 12 test (SQL özel karakter/null/dropIfExists/stream, CSV quoting/null/stream/404, JSON yapı/404)
- `tests/audit-stats-edge.test.ts`: 4 test (boş pencere, 1-günlük pencere, geçersiz parametreler, auditsiz kullanıcı)
- Test sayısı **99 → 115** (+16 test, sıfır regresyon)

### 1.4 API Key Bazlı Rate Limiting — ✅ TAMAMLANDI
- `keyedLimiter`: x-api-key header'a göre 600 req/dk (güvenli uçlar)
- `anonymousLimiter`: IP bazlı 60 req/dk (`/health`, `/api/docs`, `/api/admin-public`)
- API key middleware öncesinde çalışır → 401'den önce rate-limit uygulanır
- 6 test ile doğrulandı (header varlığı, 401, 429, docs/admin-public limit)
- Test sayısı **115 → 121** (+6 test, sıfır regresyon)

### 1.5 Backend Lint & TS Strict Mode — ✅ TAMAMLANDI
- ESLint flat config (`eslint.config.js`) — `@eslint/js` + `typescript-eslint` recommended rules
- `npm run lint` / `npm run lint:fix` / `npm run typecheck` script'leri eklendi
- `snapshots.service.ts`, `diff.service.ts`, `export.service.ts`, `data.service.ts`, `audit.service.ts`, `audit.middleware.ts`, `logger.ts` — tüm ESLint hataları düzeltildi
- Testler 121/121 geçiyor, lint clean, `tsc --noEmit` clean

---

## 2. ORTA VADE (Yeni Özellikler)

### 2.1 Webhook Sistemi — ✅ TAMAMLANDI
- `010_webhooks.sql` migration: `webhooks` + `webhook_logs` tablolari
- CRUD API: `GET/POST /api/projects/:pid/webhooks`, `GET/PATCH/DELETE /:id`, `GET /:id/logs`
- `webhooks.service.ts` — create/update/delete/list/get + `fireWebhooks` (non-blocking `fetch` ile HTTP POST, 10sn timeout, HMAC secret header)
- `data.service.ts` — `createRow`, `updateRow`, `deleteRow` sonrasi webhook tetikleme (fire-and-forget)
- Proje bazli veya tablo bazli webhook (table_id = null tum tablolar)
- `webhook_logs` — her atesleme kaydi (status_code, request/response body, error)
- 10 test ile dogrulandi (CRUD, 404, project isolation, logs, project-wide webhook)
- Test sayisi **121 → 131** (+10 test, sifir regresyon)

### 2.2 Veri Doğrulama Kuralları — ✅ TAMAMLANDI
- Migration 012: `column_validations` tablosu (CHECK ile rule_type kısıtlaması)
- CRUD: `GET/POST/PATCH/DELETE /projects/:pid/tables/:tid/columns/:cid/validations`
- Validation engine (`validateWithRules`) — type check sonrası çalışır
  - `regex`: RegExp pattern eşleştirme
  - `min`/`max`: Numeric değer veya string uzunluğu
  - `enum`: İzin verilen değerler listesi (JSON array veya virgülle ayrılmış)
  - `email`: Email formatı (`/^[^\s@]+@[^\s@]+\.[^\s@]+$/`)
  - `url`: URL formatı (`/^https?:\/\/.+/`)
- Unique constraint: her kolonda her tip kuraldan en fazla bir tane
- Hata kodu: `VALIDATION_FAILED`
- `createRow`, `updateRow`, `bulkInsertRows`'da otomatik çalışır
- 10 test ile doğrulandı (CRUD, duplicate rule, email/regex enforcement)
- Test sayısı **146 → 156** (+10 test, sıfır regresyon)

### 2.3 Görünümler (Views) — ✅ TAMAMLANDI
- Migration 013: `views` tablosu (name, table_id, filter_json, sort_json)
- CRUD: `GET/POST/PATCH/DELETE /api/projects/:pid/views`
- View execution: `GET /:viewId/rows` — kaydedilmiş filter+sort'u `searchRows` ile replay eder
- Mevcut `FilterGroup`/`SortSpec` tiplerini ve search altyapısını kullanır
- 9 test ile doğrulandı (CRUD, execution, filter/sort, 404, view without filter)
- Test sayısı **156 → 165** (+9 test, sıfır regresyon)

### 2.4 Harici DB Bağlantısı + Import — ✅ TAMAMLANDI
- Migration 014: `external_connections` tablosu
- CRUD: `GET/POST/PATCH/DELETE /api/projects/:pid/external`, `/:id/test`, `/:id/introspect`, `/:id/import`
- Connection pool: PostgreSQL (`pg`), MySQL (`mysql2`), SQLite (`better-sqlite3`) driver abstraction
- `createDriver()` factory + `ExternalDriver` interface (connect/disconnect/test/introspect/readTableRows)
- Schema introspection: `information_schema.columns` (PG/MySQL), `PRAGMA table_info` (SQLite)
- Type mapping engine (PG/MySQL/SQLite → DBCreate types) with separate maps per dialect
- Data import: `createTable` + `createColumn` + `bulkInsertRows` ile hedef projeye aktarım
- `importFromExternal` — tüm tabloları veya `tableNames` filtresiyle belirtilenleri import eder
- 9 test ile doğrulandı (CRUD, test connection with :memory: sqlite, 404 on missing, invalid dbType rejection)
- Test sayısı **165 → 174** (+9 test, sıfır regresyon)

### 2.5 Satır Bazlı Audit Log + Diff — ✅ TAMAMLANDI
- Mevcut audit log'a `changes` JSON kolonu ekle
- Hangi kolonun hangi değerden hangi değere değiştiği
- `GET /api/audit/:entryId/diff`

### 2.6 CSV/JSON Import Validation Raporu — ✅ TAMAMLANDI
- `validateDataAgainstSchema` structured error dönüşü (field/code/message)
- `POST /api/projects/:pid/tables/:tid/rows/import` endpoint — JSON array veya CSV (text/csv) destekler
- Duplicate unique key tespiti (is_unique kolonlarda çakışma kontrolü)
- `format=csv` query param ile hata raporu CSV indirme
- `continueOnError` ile hatalı satırları atlayıp devam etme
- Hata kodları: `UNKNOWN_FIELD`, `REQUIRED_FIELD`, `NULL_VALUE`, `TYPE_MISMATCH`, `DUPLICATE_KEY`, `DB_ERROR`
- 10 test ile doğrulandı (JSON import, CSV import, structured errors, duplicate key, report download)
- Test sayısı **136 → 146** (+10 test, sıfır regresyon)

---

## 3. UZUN VADE (Büyük Özellikler)

### 3.1 Çoklu Kullanıcı İşbirliği (RBAC) — ✅ TAMAMLANDI
- Proje bazlı `owner/editor/viewer` rolleri
- `project_members` tablosu (user_id, project_id, role)
- `requireProjectAccess` middleware revizyonu
- Frontend: Member management UI

### 3.2 WebSocket / SSE Real-time — ✅ TAMAMLANDI
- `ws` veya `express-ws` ile WebSocket endpoint
- Tablo CRUD olaylarında broadcast
- Frontend: `useWebSocket` hook ile canlı güncelleme
- Online kullanıcı göstergesi

### 3.3 GraphQL Endpoint Üretici — ✅ TAMAMLANDI
- Schema → GraphQL schema dönüşümü
- `POST /api/projects/:pid/graphql`
- Query, Mutation, Subscription desteği
- Apollo Server Express entegrasyonu

### 3.4 Plugin Sistemi — ✅ TAMAMLANDI
- `vm2`/`isolated-vm` ile güvenli JS sandbox
- beforeInsert, afterUpdate, validate gibi hook noktaları
- Plugin CRUD API + store

### 3.5 CLI Tool — ✅ TAMAMLANDI
- `@dbcreate/cli` paketi
- `dbcreate project:list`, `dbcreate export:sql`, `dbcreate schema:push`
- Node.js + TypeScript + Commander.js

### 3.6 OpenTelemetry / Metrikler — ✅ TAMAMLANDI
- `@opentelemetry/instrumentation-http/express`
- Prometheus `/metrics` endpoint'i
- Jaeger/Zipkin trace export
- Request latency, DB query süresi, error rate metrikleri

### 3.7 SDK Çoklu Dil Desteği — ✅ TAMAMLANDI
- `clients/python/` — Python SDK (`httpx`), `DBCreateClient`, tüm CRUD + export/snapshot/auth
- `clients/go/` — Go SDK (`net/http`), `dbcreate.Client`, typed models, query params
- `clients/java/` — Java SDK (Retrofit + OkHttp + Gson), `DBCreateClient`, `Models`
- Her SDK auth (x-api-key), projects, tables, columns, rows (CRUD/search/pagination), export, snapshot, health metodlarını kapsar
- Mevcut OpenAPI spec (424 satır) referans alındı

### 3.8 OAuth2/OIDC Identity Provider — ✅ TAMAMLANDI
- Migration 017: `oauth_providers` + `user_oauth_accounts` tablolari
- Passport.js: Google (passport-google-oauth20) ve GitHub (passport-github2) stratejileri
- `GET /api/oauth` — aktif saglayicilari listeler
- `GET /api/oauth/:provider` — OAuth provider'a yonlendirir
- `GET /api/oauth/:provider/callback` — callback sonrasi token birlestirmesi
- Token binding: OAuth login mevcut `issueToken` ile calisir, kullanici yoksa otomatik olusturulur
- E-posta eslesmesi: ayni email ile kayitli kullanici varsa OAuth hesabi baglanir
- `OAUTH_GOOGLE_CLIENT_ID/SECRET`, `OAUTH_GITHUB_CLIENT_ID/SECRET` env vars
- `OAUTH_FRONTEND_REDIRECT` ile callback sonrasi frontend'e token ile yonlendirme
- 4 test ile dogrulandi (providers list, unsupported provider, callback hata, rate-limit bypass)

---

## 4. ALTYAPI & BAKIM

### 4.1 Migration Version Tracking — ✅ TAMAMLANDI
- Mevcut sıralı dosya isimleri (001_, 002_...) korunur
- `_migrations` tablosuna checksum + duration eklenir
- Rollback desteği (opsiyonel)

### 4.2 API Versiyonlama — ✅ TAMAMLANDI
- `/api/v1/projects`, `/api/v2/projects`
- Express router mount noktası
- Versiyon bazlı middleware farkı
- Deprecation header (`Sunset`, `Deprecation`)

### 4.3 OpenAPI Spec Canlı Tutma — ✅ TAMAMLANDI
- Zod schema → OpenAPI dönüşümü (zod-to-json-schema)
- Otomatik spec güncelleme CI gate
- Spec versioning

### 4.4 Standart Hata Kodları — ✅ TAMAMLANDI
- `ERR_VALIDATION`, `ERR_NOT_FOUND`, `ERR_CONFLICT`, `ERR_UNAUTHORIZED`
- `error.code` alanı tüm hatalarda zorunlu
- Dokümantasyon + SDK tip desteği

---

## Uygulama Sırası

```
KISA VADE (Hafta 1-2)
├── ✅ 1.1 Keyset Pagination
├── ✅ 1.2 SQLite WAL + Performans
├── ✅ 1.3 Test Kapsamı
├── ✅ 1.4 API Key Rate Limiting
└── ✅ 1.5 Lint & TS Strict

ORTA VADE (Hafta 3-6)
├── ✅ 2.1 Webhook Sistemi
├── ✅ 2.5 Satır Bazlı Audit
├── ✅ 2.6 Import Validation
├── ✅ 2.2 Veri Doğrulama
├── ✅ 2.3 Görünümler
└── ✅ 2.4 Harici DB Import

UZUN VADE (Hafta 7+)
├── ✅ 3.1 Multi-user RBAC
├── ✅ 3.2 WebSocket Real-time
├── ✅ 3.3 GraphQL
├── ✅ 3.4 Plugin Sistemi
├── ✅ 3.5 CLI Tool
├── ✅ 3.6 OpenTelemetry
├── ✅ 3.7 Multi-lang SDK
├── ✅ 3.8 OAuth2/OIDC

ALTYAPI (Paralel)
└── ✅ 4.1 Migration → 4.2 Version → 4.3 OpenAPI → 4.4 Hata Kodları
```
