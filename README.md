# DBCreate Studio

**Lokal çalışan, no-code veritabanı yönetim sistemi + yönetilebilir REST API üreteci.**

Tarayıcıdan tablo/kolon/index/relation tanımla, satır gir, snapshot al,
CSV içeri/dışarı aktar, PostgreSQL/MySQL/SQLite SQL üret — sonra üzerinde
**dinamik veya generated REST API** yayımla. Hepsi tek bir SQLite dosyası,
sıfır cloud bağımlılığı.

[![CI](https://github.com/OWNER/REPO/actions/workflows/ci.yml/badge.svg)](.github/workflows/ci.yml)
![node](https://img.shields.io/badge/node-20%20%7C%2022-brightgreen)
![tests](https://img.shields.io/badge/tests-110%20passing-brightgreen)
![license](https://img.shields.io/badge/license-Proprietary-lightgrey)

---

## Öne çıkan özellikler

| Alan                     | İçerik                                                                                                                          |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| **Şema yönetimi**        | Tablolar, kolonlar (10 tip), indexler, ilişkiler (1-1/1-N/N-M), ER diagramı (zoom/pan/minimap), şema diff & migration üretici   |
| **Veri yönetimi**        | Satır CRUD, çoklu filtre/sıralama, virtualized scrolling (50+ satır için TanStack Virtual), inline edit, bulk import/delete, CSV/JSON/SQL export |
| **Yedek & versiyon**     | Snapshot al / geri yükle (yeni proje olarak), backup JSON export, snapshot diff + dialect-specific migration SQL üret           |
| **Public REST API**      | `api-runtime` ayrı süreç (port 3100): dinamik runtime endpoint'ler, RBAC (rol + tablo bazlı), JWT login, audit log              |
| **Code generator**       | Node + Express + SQLite çıktısı (Zod validation + auth + OpenAPI 3.0 spec). ZIP indir, doğrudan `npm install && npm run build` |
| **Auth & güvenlik**      | scrypt password hashing, JWT-benzeri tokenlar, **multi-key API anahtar yönetimi** (her kullanıcı kendi key'lerini yönetir)      |
| **Gözlemlenebilirlik**   | pino structured logging, request-id (`x-request-id`) middleware, audit log, rate limit                                          |
| **DX & i18n**            | Cmd/Ctrl+K komut paleti, klavye kısayolları, dark/light tema, TR/EN tam yerelleştirme                                            |
| **Test & CI**            | 110 test (76 backend + 4 api-runtime + 30 frontend), GitHub Actions Node 20/22 matrix                                            |

---

## Mimari

```mermaid
flowchart LR
  user["Studio kullanıcısı"]
  publicClient["Public API tüketicisi"]
  user -- "http://localhost:5173" --> nginx
  publicClient -- "https://api.example.com" --> nginxPub

  subgraph host["Tek sunucu / lokal makine"]
    nginx["nginx<br/>(reverse-proxy + SPA)"]
    nginxPub["nginx<br/>(public API)"]

    nginx -- "static" --> frontend["frontend/dist<br/>(React 19 + Vite + Tailwind v4)"]
    nginx -- "/api/* → :3000" --> backend["backend<br/>Express + pino + zod"]
    nginxPub -- ":3100" --> runtime["api-runtime<br/>(public REST + JWT + RBAC)"]

    backend -. "REST" .-> sdk["@dbcreate/client SDK"]
    frontend -. "fetch" .-> sdk

    backend -- read/write --> db[("SQLite<br/>nocode.db")]
    runtime -- read/write --> db
    backend -- "şema → spec" --> core["@dbcreate/runtime-core<br/>(OpenAPI + validation + codegen)"]
    runtime -- "şema → spec" --> core
  end
```

Repo yapısı:

```
DBCREATE/
├─ backend/             Studio REST API (Express + SQLite + zod + pino)
├─ api-runtime/         Yayınlanan projelerin public REST API'si
├─ packages/
│  ├─ runtime-core/     Şema → OpenAPI + Zod + codegen (shared)
│  └─ sdk/              @dbcreate/client - tipli fetch SDK
├─ frontend/            React 19 + Vite 7 + Tailwind v4 + shadcn-style UI
├─ docs/
│  └─ self-hosting.md   PM2 + nginx + SQLite backup kılavuzu
├─ .github/workflows/
│  └─ ci.yml            Node 20/22 matrix + lint + build + 3 test paketi
├─ ROADMAP.md           Detaylı iş kalemleri (tamamlanan + bekleyen)
├─ package.json         concurrently + workspace orkestrasyon
└─ README.md
```

---

## Hızlı başlangıç

### Gereksinimler

- **Node.js 20 LTS** veya **22 LTS** (`node --version`)
- npm 10+

### 1. Bağımlılıkları kur

```bash
npm run install:all
```

Bu komut: root + 5 workspace için `npm install` (`runtime-core`, `sdk`, `backend`, `api-runtime`, `frontend`).

### 2. Geliştirme stack'ini başlat

```bash
npm run dev
```

`concurrently` ile 5 süreç paralel çalışır:

| Prefix       | Süreç              | URL                          |
| ------------ | ------------------ | ---------------------------- |
| `[sdk]`      | SDK `tsc --watch`  | -                            |
| `[core]`     | runtime-core watch | -                            |
| `[api]`      | Studio backend     | `http://127.0.0.1:3000`      |
| `[runtime]`  | api-runtime        | `http://127.0.0.1:3100`      |
| `[web]`      | Vite dev server    | `http://localhost:5173`      |

Tarayıcıyı manuel açın → `http://localhost:5173` → kayıt ol → ilk projeyi oluştur.

### 3. Production build

```bash
npm run build
```

Sırasıyla `runtime-core → sdk → backend → api-runtime → frontend` derler:

- `backend/dist/` (Node.js)
- `api-runtime/dist/` (Node.js)
- `packages/{sdk,runtime-core}/dist/` (ESM + .d.ts)
- `frontend/dist/` (statik web app)

### 4. Production start

```bash
npm start              # Studio backend
npm run start:runtime  # api-runtime
```

Detaylı production deployment için → **[docs/self-hosting.md](./docs/self-hosting.md)** (PM2 + nginx + Let's Encrypt + otomatik SQLite backup).

---

## Tüm script'ler

| Komut                       | Açıklama                                                        |
| --------------------------- | --------------------------------------------------------------- |
| `npm run install:all`       | 6 paket için `npm install`                                      |
| `npm run dev`               | 5 süreci paralel başlat                                         |
| `npm run dev:backend`       | Sadece Studio API                                               |
| `npm run dev:frontend`      | Sadece UI                                                       |
| `npm run dev:runtime`       | Sadece api-runtime                                              |
| `npm run dev:sdk`           | SDK watch                                                       |
| `npm run dev:runtime-core`  | Runtime core watch                                              |
| `npm run build`             | Tüm zinciri derle                                               |
| `npm run build:<paket>`     | Tek paketi derle (`sdk`, `runtime-core`, `backend`, `api-runtime`, `frontend`) |
| `npm test`                  | Backend Vitest                                                  |
| `npm run test:all`          | Backend + api-runtime + frontend testleri                       |
| `npm run lint`              | Frontend ESLint                                                 |
| `npm start`                 | Built Studio backend'i çalıştır                                 |
| `npm run start:runtime`     | Built api-runtime'ı çalıştır                                    |
| `npm run clean`             | Tüm `dist/` klasörlerini sil                                    |

---

## Konfigürasyon

### Backend (`backend/.env`)

| Değişken                  | Default                  | Açıklama                                                  |
| ------------------------- | ------------------------ | --------------------------------------------------------- |
| `NODE_ENV`                | `development`            | `production`'da pino JSON; aksi takdirde renkli pretty   |
| `PORT`                    | `3000`                   | Studio API portu                                          |
| `API_KEY`                 | -                        | Global `x-api-key` (boş ise sadece DB-key kabul edilir)   |
| `SQLITE_PATH`             | `./data/nocode.db`       | SQLite dosya yolu                                         |
| `TOKEN_TTL_SECONDS`       | `2592000` (30 gün)       | Studio bearer token süresi                                |
| `LOG_LEVEL`               | (NODE_ENV'e göre)        | `silent`/`error`/`warn`/`info`/`debug`/`trace`            |

### api-runtime (`api-runtime/.env`)

| Değişken                   | Default     | Açıklama                              |
| -------------------------- | ----------- | ------------------------------------- |
| `API_RUNTIME_PORT`         | `3100`      | Public API portu                      |
| `API_RUNTIME_HOST`         | `127.0.0.1` | Listen host                           |
| `API_RUNTIME_TOKEN_TTL`    | `3600`      | Access token süresi (saniye)          |
| `API_RUNTIME_REFRESH_TTL`  | `2592000`   | Refresh token süresi (saniye)         |
| `SQLITE_PATH`              | `./data/nocode.db` | **Backend ile aynı dosya**     |

### Frontend

Tarayıcıdan `Settings` sayfasında `baseUrl` + `apiKey` ayarlanır; `localStorage`'a yazılır. Tema, dil, Vitrual scroll eşiği vb. de aynı sayfada.

---

## Tek seferlik kontrol

Tüm test paketlerini yerel olarak doğrulamak için:

```bash
npm run build
npm run test:all
npm run lint
```

Bu üç komut CI'da da koşar — sıfır hata gerektirir.

---

## Yol haritası

Detaylı kapsam ve durum için **[ROADMAP.md](./ROADMAP.md)**.

**Tamamlanan ana başlıklar**:

- Backend (Express + SQLite + zod + auth + audit + snapshot + backup + template + streaming export + OpenAPI + pino)
- SDK (`@dbcreate/client` — tüm endpoint'ler tipli)
- Frontend (Projects → ProjectDetail → Rows + Relations + Snapshots + Export + Audit + Templates + Settings + REST API yönetim paneli)
- UX (tema, komut paleti, kısayollar, virtualized scroll, inline edit, bulk import/delete, CSV/SQL/JSON export)
- Auth + multi-key API key yönetimi
- i18n (TR/EN tam yerelleşme)
- Yönetilebilir Public REST API (`api-runtime`) — JWT + RBAC + audit + dinamik OpenAPI
- Code generator (Node + Express + SQLite ZIP indirilebilir proje)
- **Profesyonelleşme paketi**: GitHub Actions CI (Node 20/22), Vitest+RTL frontend smoke testleri, backend test kapsam genişletme (cascade + snapshot edge), pino structured logging + request-id, multi-key API key yönetimi, self-hosting kılavuzu

**Henüz açık**:

- Lint hijyen pass (React 19 Compiler kurallarını tek tek refactor)
- Playwright e2e
- Keyset pagination
- Masaüstü paketleme (Tauri)

---

## Lisans

Özel — tüm hakları sahibine aittir.
