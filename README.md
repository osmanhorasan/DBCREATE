# DBCreate Studio

Lokal calisan **no-code veritabani API + UI** sistemi. Kullanici terminalden hicbir sey calistirmadan tarayicidan sema (tablo, kolon, index, relation) tanimlar, veri girer, filtreler, snapshot/backup alir, CSV import eder ve sema/veriyi PostgreSQL/MySQL/SQLite/CSV/JSON olarak export eder.

## Mimari

```
DBCREATE/
├─ backend/           Express + SQLite + zod (REST API + OpenAPI + auth + audit)
├─ packages/sdk/      @dbcreate/client - tipli fetch SDK
├─ frontend/          React 19 + Vite 7 + Tailwind v4 + shadcn-style UI
├─ package.json       Tum repo icin ortak scriptler (concurrently)
└─ README.md
```

- **Backend**: ~40 endpoint, SQLite tek dosya, kullanici/proje izolasyonu, scrypt auth, audit log, snapshot, backup, templates, streaming export, multi-condition search.
- **SDK**: Browser/Node uyumlu, fetch tabanli, tum endpoint'lere tipli erisim.
- **Frontend**: Tema toggle (acik/koyu/sistem), Cmd/Ctrl+K komut paleti, satir secimi + bulk delete, kolon gorunurlugu, sayfa boyutu, CSV import preview, snapshot/backup restore, filtreli audit log.

## Hizli Baslangic

### 1. Bagimliliklari kur

```bash
npm run install:all
```

Bu, root + 3 paketin bagimliliklarini sirayla kurar (`npm i` x4).

### 2. Tum stack'i tek komutla calistir

```bash
npm run dev
```

`concurrently` ile 3 surec ayni terminalde paralel calisir:

| Onek    | Surec                | URL                          |
|---------|----------------------|------------------------------|
| `[sdk]` | `tsc --watch`        | -                            |
| `[api]` | `ts-node-dev` backend | `http://127.0.0.1:3000`     |
| `[web]` | `vite dev`           | `http://localhost:5173`     |

Tarayici otomatik acilmaz; manuel `http://localhost:5173` ac.

### 3. Production build

```bash
npm run build
```

Sirasiyla SDK -> backend -> frontend derler. Cikti:

- `backend/dist/` (Node.js)
- `packages/sdk/dist/` (ESM + .d.ts)
- `frontend/dist/` (statik web app)

### 4. Tek tek surecler

| Komut                  | Aciklama                          |
|------------------------|-----------------------------------|
| `npm run dev:backend`  | Sadece API (3000)                 |
| `npm run dev:frontend` | Sadece UI (5173)                  |
| `npm run dev:sdk`      | Sadece SDK watch                  |
| `npm run build:sdk`    | SDK build                         |
| `npm run build:backend`| Backend build                     |
| `npm run build:frontend`| Frontend build                   |
| `npm test`             | Backend Vitest test suite         |
| `npm start`            | Built backend'i calistir          |
| `npm run clean`        | Tum dist klasorlerini sil         |

## Konfigurasyon

Backend `.env` (oto-yuklenir, yoksa default'lar):

| Var                | Default                          | Aciklama                    |
|--------------------|----------------------------------|-----------------------------|
| `PORT`             | `3000`                           | API portu                   |
| `API_KEY`          | `nocode-api-key-2026`            | x-api-key header'i          |
| `SQLITE_PATH`      | `./data/app.db`                  | SQLite dosya yolu           |
| `JWT_SECRET`       | (ilk acista uretilir)            | Auth token imzasi           |
| `RATE_LIMIT_MAX`   | `600`                            | 15 dk pencere request       |

Frontend ayarlari **tarayicida** Settings sayfasindan duzenlenir; localStorage'a yazilir.

## Yol Haritasi

Detayli is akisi ve sira icin **[ROADMAP.md](./ROADMAP.md)** dosyasina bak.

Kisa ozet:

- [x] Backend (zod, SQLite, auth, audit, snapshot, backup, template, streaming export, OpenAPI, vitest)
- [x] SDK (`@dbcreate/client`) — tum endpoint'ler tipli
- [x] Frontend (Projects, ProjectDetail, Rows, Snapshots, Relations + interaktif ER, Export, Audit, Templates, Settings, Login/Register)
- [x] UX cilasi (tema, komut paleti, kolon gorunurlugu/resize, multi-sort, inline edit, bulk import/delete, CSV export)
- [x] Hesap yonetimi (anonim + email/password + sifre degistirme)
- [x] i18n (TR/EN, `useT()`, persist locale, strict `MessageKey` union)
- [ ] UI cilasi: skeletons, ErrorBoundary, 404, locale-aware tarih/sayi
- [ ] API Key yonetimi paneli, sema diff & migration
- [ ] Vitest + Playwright + GitHub Actions CI
- [ ] Masaustu paketleme (Tauri)

## Lisans

Ozel - tum haklari sahibine aittir.
