# DBCreate Studio

**Lokal çalışan, no-code veritabanı yönetim sistemi + yönetilebilir REST API ve admin paneli.**

Tarayıcıdan tablo/kolon/index/relation tanımla, satır gir, snapshot al,
CSV içeri/dışarı aktar, PostgreSQL/MySQL/SQLite SQL üret — sonra üzerinde
**dinamik veya generated REST API** ve **admin paneli** yayımla. Hepsi tek bir
SQLite dosyası, sıfır cloud bağımlılığı.

**Dürüst tavan:** Yayınlanmamış projede satırlar `rows_meta.data_json` (JSON). REST açılınca (publish) gerçek SQLite tabloları oluşur; Studio Rows ve `api-runtime` aynı tabloları kullanır. Codegen ZIP aynı kolon DDL’ini ayrı bir dosyada, öneksiz tablo adıyla üretir. Milyon satır / çok kiracılı SaaS yok. GraphQL Studio sayfası deneyseldir (REST öncelikli). İsteğe bağlı `DATABASE_URL` ile Postgres runtime. Masaüstü (Tauri) yok — ürün lokal/self-host tarayıcıdır.

Windows: `C:\Windows\System32\npm` stub’ını kullanmayın; Node.js kurulumundaki `npm.cmd` ile çalıştırın. Port/`API_KEY`/`DATA_KEY`: `npm run doctor` (ilk kurulum: `npm run doctor -- --init`).

[![CI](https://github.com/osmanhorasan/DBCREATE/actions/workflows/ci.yml/badge.svg)](.github/workflows/ci.yml)
![node](https://img.shields.io/badge/node-20%20%7C%2022-brightgreen)
![version](https://img.shields.io/badge/version-0.9.1-blue)
![license](https://img.shields.io/badge/license-Proprietary-lightgrey)

---

## Öne çıkan özellikler

| Alan                     | İçerik                                                                                                                          |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| **Şema yönetimi**        | Tablolar, kolonlar (10 tip), indexler, ilişkiler (1-1/1-N/N-M), ER diagramı (zoom/pan/minimap), şema diff & migration üretici   |
| **Veri yönetimi**        | Satır CRUD, çoklu filtre/sıralama, virtualized scrolling, inline edit, bulk import/delete, CSV/JSON/SQL export                  |
| **Yedek & versiyon**     | Snapshot al / geri yükle (yeni proje olarak), backup JSON export, snapshot diff + lehçeye özel migration SQL                    |
| **Public REST API**      | `api-runtime` (port 3100): dinamik endpoint'ler, RBAC, JWT login, audit log, Swagger UI, OpenAPI 3.0, Postman v2.1              |
| **Admin paneli**         | `admin-runtime` (port 3200): şemadan üretilen CRUD UI; ZIP codegen (React + Vite)                                               |
| **Code generator**       | Node + Express + SQLite çıktısı (Zod + auth + OpenAPI 3.0). ZIP indir, `npm install && npm run build`                           |
| **Auth & güvenlik**      | scrypt, opaque Studio tokenları, multi-key API anahtarları, CORS allowlist, metrics token                                       |
| **Gözlemlenebilirlik**   | pino, request-id (`x-request-id`), audit log, Prometheus `/metrics`, rate limit                                                 |
| **DX & i18n**            | Cmd/Ctrl+K palet, kısayollar, dark/light tema, TR/EN (DE/ES kısmi)                                                              |
| **Test & CI**            | Backend + api-runtime + admin-core + frontend Vitest, Playwright e2e, GitHub Actions Node 20/22                                 |

---

## Mimari

```mermaid
flowchart LR
  user["Studio kullanıcısı"]
  publicClient["Public API tüketicisi"]
  adminUser["Admin panel"]
  user -- "http://127.0.0.1:5173" --> frontend
  adminUser -- "http://127.0.0.1:3200" --> adminRt
  publicClient -- ":3100" --> runtime

  subgraph host["Tek sunucu / lokal makine"]
    frontend["frontend<br/>React 19 + Vite"]
    adminRt["admin-runtime<br/>:3200"]
    backend["backend :3000<br/>Express + pino + zod"]
    runtime["api-runtime :3100"]
    db[("SQLite nocode.db")]
    frontend -- "/api" --> backend
    adminRt -- "manifest" --> backend
    adminRt -- "CRUD" --> runtime
    backend -- read/write --> db
    runtime -- read/write --> db
  end
```

İki Node süreci **aynı SQLite dosyasına** yazar (WAL + `busy_timeout=5000`).
Yük altında tek writer tercih edin — ayrıntı [docs/self-hosting.md](./docs/self-hosting.md).

Repo:

```
DBCREATE/
├─ backend/              Studio REST API
├─ api-runtime/          Public REST
├─ admin-runtime/        Dinamik admin SPA
├─ frontend/             Studio UI
├─ packages/
│  ├─ runtime-core/      OpenAPI + validation + query
│  ├─ admin-core/        Form field + RBAC helper
│  ├─ sdk/               @dbcreate/client
│  └─ cli/               dbcreate CLI
├─ e2e/                  Playwright
├─ docs/self-hosting.md
├─ ecosystem.config.cjs  PM2
├─ docker-compose.yml
└─ CHANGELOG.md
```

---

## Hızlı başlangıç

### Gereksinimler

- **Node.js 20 LTS** veya **22 LTS**
- npm 10+

### 1. Bağımlılıklar

```bash
npm run install:all
```

Kök + `runtime-core`, `sdk`, `admin-core`, `cli`, `backend`, `api-runtime`, `admin-runtime`, `frontend`.

### 2. Ortam

```bash
cp backend/.env.example backend/.env
cp api-runtime/.env.example api-runtime/.env
cp admin-runtime/.env.example admin-runtime/.env
```

Varsayılan `API_KEY=nocode-api-key-2026` Studio Settings ile aynıdır.

### 3. Paylaşılan paketler (ilk sefer)

```bash
npm run build:runtime-core
npm run build:sdk
npm run build:admin-core
```

### 4. Geliştirme

```bash
npm run dev
```

| Prefix      | Süreç            | URL                         |
| ----------- | ---------------- | --------------------------- |
| `[sdk]`     | SDK watch        | —                           |
| `[core]`    | runtime-core     | —                           |
| `[api]`     | Studio backend   | http://127.0.0.1:3000       |
| `[runtime]` | api-runtime      | http://127.0.0.1:3100       |
| `[web]`     | Studio UI        | http://127.0.0.1:5173       |
| `[admin]`   | Admin runtime    | http://127.0.0.1:3200       |

Tarayıcı: http://127.0.0.1:5173 → kayıt ol → proje oluştur.

### 5. Production build + start

```bash
npm run build
npm run start:all
```

`start:all` backend, api-runtime, admin preview (:3200) ve statik Studio UI (`e2e/serve-static.mjs`, port 5173) çalıştırır.

Self-host (PM2, nginx, Docker, yedek): **[docs/self-hosting.md](./docs/self-hosting.md)**.

---

## Script'ler

| Komut                      | Açıklama                                      |
| -------------------------- | --------------------------------------------- |
| `npm run install:all`      | Tüm paketler                                  |
| `npm run dev`              | 6 süreç (sdk, core, api, runtime, web, admin) |
| `npm run start:all`        | Build edilmiş süreçler                        |
| `npm run backup`           | SQLite tutarlı yedek (`scripts/backup-sqlite.mjs`) |
| `npm test` / `test:all`    | Vitest                                        |
| `npm run test:e2e`         | Playwright                                    |
| `npm run lint`             | Frontend ESLint                               |
| `npm run clean`            | `dist/`                                       |

---

## Konfigürasyon

Kök [`.env.example`](./.env.example) tam listeyi taşır.

| Değişken          | Default                    | Açıklama                          |
| ----------------- | -------------------------- | --------------------------------- |
| `API_KEY`         | (zorunlu pratikte)         | Global `x-api-key`                |
| `SQLITE_PATH`     | `./data/nocode.db`         | Backend cwd'ye göre               |
| `CORS_ORIGIN`     | (dev: yansıt)              | Virgülle origin listesi           |
| `METRICS_TOKEN`   | boş                        | Set ise `/metrics` korumalı       |
| `DATA_KEY`        | `API_KEY` fallback         | Harici DB parolası şifreleme      |
| `PLUGIN_ENABLED`  | `true`                     | `false` plugin executor'ı kapatır |

api-runtime `SQLITE_PATH` default: `../backend/data/nocode.db` — **aynı dosya**.

---

## Tek seferlik kontrol

```bash
npm run build
npm run test:all
npm run lint
```

---

## Yol haritası

[ROADMAP.md](./ROADMAP.md). Masaüstü (Tauri) henüz açık. Self-host ürünleşme notları: [CHANGELOG.md](./CHANGELOG.md).

---

## Lisans

Özel — tüm hakları sahibine aittir. [LICENSE](./LICENSE).
