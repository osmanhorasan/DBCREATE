# DBCreate — AI / geliştirici devir notu

Bu belge, projeye yeni bir yapay zeka veya geliştiricinin **bağlam kaybetmeden** devam edebilmesi için yazıldı. Son güncelleme: **2026-09-02**.

**Repo:** `C:\Users\Osman HORASAN\Documents\GitHub\DBCREATE`  
**Remote:** GitHub `osmanhorasan/DBCREATE`  
**Semver tavanı:** `0.9.x` — **1.0 iddiası yok** (Postgres/SaaS “ürün sürümü” değil).

---

## 1. Ürün özeti (30 saniye)

DBCreate Studio: lokal/self-host no-code veritabanı yönetimi + yayınlanabilir REST API (`api-runtime`) + admin panel (`admin-runtime`).

| Katman | Teknoloji | Port |
|--------|-----------|------|
| Studio UI | React + Vite | 5173 |
| Studio backend | Express + SQLite veya Postgres | 3000 |
| Public REST | `api-runtime` | 3100 |
| Admin SPA | `admin-runtime` | 3200 |

**Yayın (publish):** REST açılınca fiziksel tablolar `pub_{slug}__{tablo}` (SQLite veya PG). Unpublished satırlar `rows_meta.data_json`.

**Bilinçli olarak yok:** Tauri, çok kiracılı SaaS, kanban/takvim/AI, form builder, S3, plugin marketplace, NocoDB kopyası.

---

## 2. Git durumu (kritik)

**Branch:** `master` (son merge: PR #4 — SQLite ALTER recreate uyarısı)

**Önemli:** Aşağıdaki “Kalan işler — fazlı plan” işi **tamamlandı** ama **henüz commit / PR yok**. `git status` ile ~40 dosya modified/untracked görünür.

### Son merge edilen PR’lar (master’da)

| PR | İçerik |
|----|--------|
| #1 | 0.9.1 gerçek SQL tabloları (`pub_*`) |
| #2 | `npm run doctor -- --init` |
| #3 | Medya cascade delete |
| #4 | Yayınlanmış kolon tip/NULL recreate uyarısı (Studio) |

### Commit edilmemiş iş (bu handoff’un konusu)

Tüm fazlar (0–5) yerelde bitti; `CHANGELOG.md` **Unreleased** bölümü güncellendi.

**Yeni dosyalar (örnek):**

```
frontend/src/pages/GraphQLPage.tsx
backend/src/modules/graphql/graphql.cache.ts
backend/src/modules/plugins/pluginWorker.js
backend/src/db/postgres.ts
backend/src/db/types.ts
api-runtime/src/postgres.ts
packages/runtime-core/src/sqlDialect.ts
packages/runtime-core/src/postgresTypes.ts
backend/tests/plugins-isolate.test.ts
backend/tests/sql-dialect.test.ts
scripts/i18n-expand-de-es.mjs
```

**Önerilen sonraki adım:** Tek veya birkaç mantıklı PR’da commit + `README.md` satır 10 güncellemesi (hâlâ “GraphQL Studio UI yok” diyor — artık var).

---

## 3. Tamamlanan fazlı plan (özet)

Plan dosyası: `.cursor/plans/kalan_işler_fazları_*.plan.md` — **düzenleme**, sadece referans.

| Faz | Ne yapıldı |
|-----|------------|
| **0** | `ROADMAP.md` §10, `docs/plan-2.0-real-tables.md` 0.9.1 gerçeğine hizalandı |
| **1** | GraphQL Studio MVP: sayfa, nav, SDK, TR/EN i18n, introspection |
| **2** | Schema cache invalidate, örnek sorgular, curl, SDL indir |
| **3** | DE/ES: `fillLocale(en, overrides)`, ~933 override, strict `Record<MessageKey,string>`, Settings “kısmi” rozeti kalktı |
| **4** | Plugin: `worker_threads` + `pluginWorker.js`, testler, `self-hosting.md` |
| **5** | Opsiyonel `DATABASE_URL` Postgres runtime (backend + api-runtime), `runtime-core` PG DDL/dialect |

---

## 4. Mimari notlar

### 4.1 GraphQL (deneysel)

- **Backend:** `POST /api/projects/:projectId/graphql` — HTTP 200, gövde `{ ok, data: { data, errors } }`
- **SDL:** `GET /api/projects/:projectId/graphql/schema` → `{ sdl }`
- **Cache:** `backend/src/modules/graphql/graphql.cache.ts` — tablo/kolon CRUD sonrası `invalidateGraphQlCache(projectId)` (`schema.service.ts`)
- **Studio:** `frontend/src/pages/GraphQLPage.tsx`, route `App.tsx` → `graphql`
- **SDK:** `client.graphql.execute()`, `client.graphql.schema()`
- **Test:** `backend/tests/graphql.test.ts`

REST öncelikli; subscription / GraphiQL / FK GraphQL tipleri yok.

### 4.2 Plugin isolate

- **Eski:** süreç içi `node:vm`
- **Yeni:** `backend/src/modules/plugins/pluginWorker.js` + `Worker` (`plugins.service.ts`)
- `ctx` JSON serialize; blocklist (`require`, `process`, vb.); 5 sn timeout
- `PLUGIN_ENABLED=false` → executor kapalı
- **Build:** `backend/package.json` build script worker dosyasını `dist/` altına kopyalar
- **Test:** `backend/tests/plugins-isolate.test.ts`, `plugins.test.ts`

Çok kiracılı güvenlik iddiası **yok**.

### 4.3 Postgres runtime (opsiyonel)

- **Env:** `DATABASE_URL` — `backend/src/config/env.ts`, `api-runtime/src/config.ts`
- **Soyutlama:** `backend/src/db/types.ts` → `SqlDb` (`dialect`, get/all/run/exec)
- **SQLite:** `backend/src/db/sqlite.ts` (mevcut + PG dalı)
- **Postgres:** `backend/src/db/postgres.ts`, `api-runtime/src/postgres.ts`
- **SQL çevirisi:** `packages/runtime-core/src/sqlDialect.ts` (`sqliteSqlToPostgres`, `?` → `$n`, `PRAGMA table_info` → `information_schema`)
- **DDL:** `packages/runtime-core/src/sqliteDdl.ts` — `dialect: 'postgres'`, `buildAlterColumnSql`, `pgColumnDrift`
- **Publish:** `publish.service.ts` — PG’de ALTER COLUMN dener; SQLite’da recreate uyarısı

**Sınırlar:**

- Harici bağlantılar (`external`) canlı runtime DB **değil**
- Codegen ZIP hâlâ **SQLite** stack
- İki süreçte **aynı** `DATABASE_URL` şart
- Production PG migration’ları SQLite migration SQL’inden türetilir — edge case’ler olabilir; gerçek PG ile smoke test önerilir

### 4.4 i18n DE/ES

- `frontend/src/i18n/messages.ts`:
  - `deOverrides` / `esOverrides`
  - `fillLocale(en, overrides)` → tam `Record<MessageKey, string>`
  - `MESSAGES: Record<Locale, Record<MessageKey, string>>`
- Genişletme script’i: `scripts/i18n-expand-de-es.mjs` (prefix bazlı EN→DE/ES kelime değişimi)
- Eksik çeviriler pratikte EN’e düşer (override yoksa `fillLocale` ile)
- `admin-runtime` ayrı TR-only app — bu faza dahil değil

---

## 5. Geliştirme komutları (Windows)

Node.js `npm.cmd` kullan (System32 `npm` stub değil):

```powershell
cd C:\Users\Osman HORASAN\Documents\GitHub\DBCREATE
npm run install:all
npm run build:runtime-core
npm run build:sdk
npm run doctor -- --init
npm run dev
```

**SDK / runtime-core değişince:**

```powershell
npm --prefix packages/runtime-core run build
npm --prefix packages/sdk run build
```

**Test:**

```powershell
npm --prefix backend test
npm --prefix backend test -- tests/graphql.test.ts tests/plugins.test.ts tests/plugins-isolate.test.ts tests/sql-dialect.test.ts
npm --prefix frontend run build
npm --prefix api-runtime run build
node --test scripts/doctor.test.mjs
```

**Lint:** `react-hooks/incompatible-library` kasten `warn` — iş maddesi değil.

---

## 6. Ortam değişkenleri

| Değişken | Nerede | Anlam |
|----------|--------|--------|
| `API_KEY` | backend | Studio global anahtar |
| `DATA_KEY` | backend | Harici DB şifre şifreleme |
| `SQLITE_PATH` | backend, api-runtime | Varsayılan DB dosyası |
| `DATABASE_URL` | backend, api-runtime | Opsiyonel Postgres (ikisi **aynı**) |
| `PLUGIN_ENABLED` | backend | `false` → plugin çalışmaz |
| `API_RUNTIME_PORT` | api-runtime | 3100 |

Örnekler: `backend/.env.example`, `api-runtime/.env.example`, kök `.env.example`

---

## 7. Önemli dosya haritası

```
backend/src/
  db/sqlite.ts          # getDb() giriş — SQLite veya PG
  db/postgres.ts        # PG pool + migration runner
  modules/graphql/      # routes, service, cache
  modules/plugins/      # service + pluginWorker.js
  modules/publish/      # publish + PG/SQLite drift
  modules/schema/       # invalidateGraphQlCache çağrıları

frontend/src/
  pages/GraphQLPage.tsx
  i18n/messages.ts      # ~4k satır; de/es overrides

packages/
  runtime-core/         # sqliteDdl, sqlDialect, sqlStore, postgresTypes
  sdk/                  # graphql.execute, graphql.schema

api-runtime/src/
  db.ts                 # SQLite veya PG
  postgres.ts

docs/
  self-hosting.md       # PG + plugin notları güncellendi
  plan-2.0-real-tables.md
```

---

## 8. Bilinen tutarsızlıklar / yapılacaklar

1. **`README.md` satır ~10:** “GraphQL Studio UI yok” — artık **var**; güncellenmeli.
2. **Commit yok:** Tüm uncommitted değişiklikler PR’a alınmalı.
3. **Postgres:** Unit testler var (`sql-dialect.test.ts`); gerçek `DATABASE_URL` ile entegrasyon smoke testi yapılmadı (CI’da PG yok).
4. **DE/ES kalitesi:** Script ile kelime-tabanlı çeviri; native kalite için insan gözden geçirmesi gerekir.
5. **`messages.ts` boyutu:** ~4100 satır; ileride `locales/de.ts` gibi dosyalara bölünebilir.
6. **Plan dosyası** (`.cursor/plans/...`): kullanıcı **düzenletme** istemiyor.

---

## 9. Yapma listesi (ürün kararları)

- Semver’i 1.0’a çıkarma
- Tauri, SaaS, kanban, AI, form builder, S3, plugin marketplace
- Harici DB’yi canlı runtime sanma
- Codegen ZIP’i Postgres’e çevirme (ayrı karar olmadan)
- `isolated-vm` (native) — tercih edilmedi; `worker_threads` kullanılıyor

---

## 10. Commit / PR önerisi

Tek PR veya bölünmüş:

1. **feat/graphql-studio** — GraphQL UI + cache + SDK + test
2. **feat/i18n-de-es** — messages + script + Settings
3. **feat/plugin-worker** — isolate + test + docs
4. **feat/postgres-runtime** — db abstraction + runtime-core + doctor + env

Ya da tek PR: `feat: GraphQL studio, DE/ES, plugin isolate, optional Postgres runtime`

**CHANGELOG:** `Unreleased` zaten dolu; release tag’inde 0.9.2 veya patch kararı kullanıcıya kalmış.

---

## 11. Hızlı doğrulama checklist

- [ ] `npm --prefix backend test` yeşil
- [ ] `npm --prefix frontend run build` yeşil
- [ ] `npm --prefix api-runtime run build` yeşil
- [ ] Studio → proje → GraphQL → introspection + basit query
- [ ] Plugin CRUD + satır hook’u (`plugins.test.ts`)
- [ ] (Opsiyonel) `DATABASE_URL` ile backend + api-runtime ayağa kalkıyor
- [ ] Settings → DE/ES seçimi, rozet yok
- [ ] `npm run doctor`

---

## 12. İletişim / dil

- Kullanıcı tercihi: yanıtlar **Türkçe** (“Horasan” üslubu).
- Commit mesajları: İngilizce veya Türkçe — repoda karışık; PR başlığı İngilizce olabilir.

---

*Bu dosyayı yeni bir sohbete yapıştırarak veya `@docs/AI-HANDOFF.md` referansı vererek devam edebilirsiniz.*
