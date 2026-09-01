# DBCreate Studio – Yol Haritası ve İş Akışı

Bu doküman projenin **mevcut durumunu**, **kalan iş kalemlerini** ve **uygulama sırasını** tek bir yerde tutar. Her madde küçük bir PR/commit grubuna karşılık gelir; sıralama önerilen iş akışıdır.

> Durum etiketleri:
> - `[x]` tamamlandı
> - `[~]` kısmen tamamlandı
> - `[ ]` planlandı

---

## 0. Tamamlanan Temel Altyapı

- [x] Backend: Express + SQLite + zod, ~40 endpoint, auth (scrypt + JWT), audit log, snapshot/backup, template, streaming export, multi-condition search.
- [x] SDK (`@dbcreate/client`): Tüm endpoint’ler için tipli fetch API.
- [x] Frontend: Projects, ProjectDetail, Rows, Snapshots, Relations (interaktif ER), Export, Audit, Templates, Settings, Login/Register sayfaları.
- [x] UX: Tema toggle (açık/koyu/sistem), Cmd/Ctrl+K komut paleti, satır seçimi + bulk delete, kolon görünürlüğü, sayfa boyutu, drag-resize kolon genişlikleri, çoklu kolon sıralama, satır içi düzenleme, CSV import preview, bulk paste, audit CSV export.
- [x] Hesap yönetimi: anonim mod + email/password girişi + parola değiştirme.
- [x] **i18n**: TR/EN sözlükler, `useT()` hook, `{var}` interpolasyonu, persist eden Zustand locale store, `Settings` içinde dil seçici, tüm sayfalar bağlandı, `MessageKey` strict union ile derleme-zamanı doğrulama.

---

## 1. UI cilası ve dayanıklılık (öncelik: **şimdi**)

Görsel olarak küçük ama her sayfada hissedilen iyileştirmeler.

- [x] **Loading skeletons**: `ProjectsGridSkeleton`, `TableListSkeleton`, `DataTableSkeleton`, `CardListSkeleton` bileşenleri eklendi; ProjectsPage, ProjectDetailPage (tablo listesi + kolon tablosu), RowsPage'e bağlandı.
- [x] **Global ErrorBoundary**: render hatalarını yakalayıp dostça mesaj/detay aç-kapa/yeniden deneme & ana sayfaya dön butonları gösteren üst-seviye bileşen `ErrorBoundary.tsx` eklendi ve `App.tsx`'te `BrowserRouter`'ın altına yerleştirildi.
- [x] **404 NotFound sayfası**: `NotFoundPage.tsx` eklendi; `*` route'ları (hem AppShell altı hem dışı) buraya yönlendiriliyor. Marka uyumlu, projelere dönüş butonlu.
- [x] **Locale-aware tarih/sayı formatlama**: `i18n/format.ts` içinde `useFormatDate`, `useFormatDateOnly`, `useFormatNumber`, `useFormatRelative` hook'ları (BCP47 eşleme: tr→tr-TR, en→en-US). ProjectsPage, SnapshotsPage, AuditPage tarihleri; RowsPage ve AuditPage sayfa/kayıt sayıları yerele göre formatlanıyor.
- [x] **Kısayol cheat-sheet** dialogu: `KeyboardShortcutsDialog` + `useKeyboardShortcutsDialog` (input/textarea/contentEditable üzerinde tetiklenmez). `?` tuşu veya sol panel butonu ile açılır; AppShell'e bağlı. Genel/gezinme/satır editörü grupları altında 11 kısayol listelenir; macOS'ta `Ctrl` otomatik `⌘` gösterilir.

---

## 2. Backend yönetim panelleri

- [x] **API Key yönetimi UI**: `ApiKeysCard` (Settings), multi-key backend + SDK — aşağıdaki "Multi-key API key yönetimi" maddesiyle tamamlandı.
- [x] **Audit istatistikleri özet kartı**: yeni `GET /api/audit/stats?windowDays=&topN=` endpoint'i; `AuditStatsPanel` ile bugünkü/24s/N gün toplam, top action, top resource, günlük dağılım sparkbars ve action/resource breakdown bar'ları. SDK'da `client.audit.stats()` + `AuditStats` tipi.
- [x] **Şema diff & migration üretimi**: yeni `GET /api/projects/:projectId/snapshots/:snapshotId/diff?compareTo=current|<otherSnapshotId>&dialect=sqlite|postgres|mysql` endpoint'i. Schema diff hesabı isim bazlı eşleme ile (tablolar/kolonlar/indeksler/relations); kolon değişikliklerinde `type/nullable/isPrimary/isUnique/defaultValue` izlenir. Migration üretici SQLite/Postgres/MySQL için uygun ALTER stratejilerini seçer (SQLite kolon değişikliğinde uyarı + recreate önerisi). Frontend SnapshotsPage'de "Karşılaştır" butonu, dialog içinde kıyas/dialect seçimi, eklenen/silinen/değişen tablolar+kolonlar+indeksler+relations için renkli rozet listesi, üretilen SQL için kopyala/indir butonları, uyarı paneli. SDK'da `client.snapshots.diff(projectId, id, { compareTo, dialect })` + `SnapshotDiffResult` tipleri. Backend testleri (4 case) eklendi.
- [x] **Konfigürasyon dışa aktarımı**: OpenAPI 3.0 spec ve Postman v2.1 koleksiyonu üretimi. Yeni `GET /api/docs/openapi.json` ve `GET /api/docs/postman.json` endpoint'leri (API key gerektirmez, `?download=true` ile attachment); Postman generator `baseUrl/apiKey/token` değişkenleri + path/query parametre eşlemesi yapar. SettingsPage'de "API dokümantasyonu" kartı: Swagger UI'ı yeni sekmede aç, OpenAPI/Postman koleksiyonunu indir, URL kopyala. SDK'da `client.docs.openapiUrl/postmanUrl/swaggerUrl/fetchOpenapi/fetchPostman`.
- [x] **Multi-key API key yönetimi**: artık her kullanıcı kendi adına birden çok API key üretebilir.
  - **Migration 008** `api_keys` tablosu (id, user_id (FK → users, CASCADE), name, prefix, key_hash, created_at, last_used_at, revoked_at). Prefix/revoked/user index'leri eklendi.
  - **Backend modülü `apiKeys/`**: `createApiKey` (256-bit secret, sha256 hash, plaintext sadece response'da bir kez), `listApiKeys`, `revokeApiKey`, `findActiveByRawKey` (prefix ile aday filtre + hash eşleşmesi), `recordKeyUsage` (last_used_at, fire-and-forget). REST endpoints: `GET/POST /api/api-keys`, `DELETE /api/api-keys/:keyId` — JWT login zorunlu, user-scoped.
  - **Auth middleware**: `x-api-key` header'ı önce env `API_KEY` ile (admin/back-compat), sonra `api_keys` tablosundaki aktif kayıtlarla eşleştirilir; DB key başarılı olursa key sahibi `req.user`'a yapıştırılır (JWT olmadan da kullanılabilir).
  - **SDK**: `client.apiKeys.list/create/revoke` + `ApiKeySummary` / `ApiKeyCreateResponse` tipleri.
  - **Frontend**: yeni `components/ApiKeysCard.tsx` — Settings sayfasında "API anahtarları" kartı. Create form, plaintext'i tek seferlik dialog ile gösterir (uyarı + kopyala butonu), liste (aktif/iptal rozeti, prefix, oluşturma + son kullanım), revoke (onaylı). i18n için 22 TR + 22 EN anahtarı eklendi.
  - **Testler**: `backend/tests/api-keys.test.ts` 8 test — auth zorunluluğu, plaintext one-shot, listede hash sızıntısı yok, DB key ile auth, sahte key reddi, revoke akışı, 404 unknown, kullanıcılar arası izolasyon.

---

## 3. Performans ve büyük veri desteği

- [x] **RowsPage virtualized scrolling** (TanStack Virtual): `frontend/src/pages/RowsPage.tsx` içine `DataTableBody` bileşeni eklendi; satır sayısı `VIRTUAL_THRESHOLD=50`'yi geçtiğinde `useVirtualizer` ile padding-spacer stratejisi devreye girer (36 px tahmini satır yüksekliği, 12 satır overscan, 560 px viewport, sticky `<thead>`). Mevcut satır seçimi, kolon görünürlüğü, drag-resize, satır içi düzenleme ve çift tıklayarak hücre/satır düzenleme aynen çalışır. `PAGE_SIZE_OPTIONS`'a 500 ve 1000 eklendi.
- [x] **Tip-bazlı kolon filtreleri**: `frontend/src/lib/filterOps.ts` ile tipine göre operatör listesi (text/number/bool/date/datetime/json), tipine uygun value input (number, date, datetime-local, true/false select). Field değiştiğinde geçersiz operatör otomatik default'a düşer; `isNull/isNotNull` value alanını gizler.
- [x] **Server-side pagination optimizasyonları** (mevcut LIMIT/OFFSET üstüne keyset pagination opsiyonu).
- [x] **ER görünümü zoom/pan + minimap**: RelationsPage ER canvas artık boş alanda sürükleyerek pan, mouse wheel ve +/- butonlarıyla zoom, "Sığdır" ve "Görünümü sıfırla" kontrolleri, kalıcı viewport state (`dbcreate.er.view.*`) ve sağ alt minimap destekli. Kart sürükleme koordinatları zoom/pan altında doğru çalışır.

---

## 4. Test ve CI/CD

- [x] **Frontend smoke testleri**: Vitest + React Testing Library + jsdom kuruldu (`frontend/vitest.config.ts`, `src/test/setup.ts`). 8 test dosyasında **30 test** geçer: `useT` (TR/EN + interpolasyon + fallback), `useLocale` / `useTheme` / `useAuth` / `useSettings` store'ları, `filterOps` pure fonksiyonları, `NotFoundPage` render (her iki dil), loading skeleton'ları. CI workflow'u `npm --prefix frontend test`'i de koşturur. `tsconfig.app.json` `*.test.ts(x)` dosyalarını exclude eder.
- [x] **Playwright e2e**: login → proje oluştur → tablo → satır akışı.
- [x] **Structured logging (pino + request-id)**: backend + api-runtime ortak desen. Dev'de `pino-pretty` renkli/tek satır, prod'da JSON. `customLogLevel` ile 4xx → warn, 5xx → error. `Authorization`/`x-api-key`/`x-api-client-token` redact. `x-request-id` header otomatik üretim + client echo (CORS exposed). `LOG_LEVEL` env (test → silent). 3 yeni test (`backend/tests/request-id.test.ts`).
- [x] **Multi-key API key yönetimi**: migration 008 + backend `apiKeys/` modülü + middleware DB-key lookup + SDK + `frontend/src/components/ApiKeysCard.tsx` (Settings sayfasında) + 8 backend test. Plaintext sadece bir kez gösterilir (dialog), prefix indexli aday filtre + sha256 eşleşme, user-scoped revoke.
- [x] **Self-hosting kılavuzu**: `docs/self-hosting.md` — PM2 ecosystem config, nginx reverse-proxy (HTTPS dahil), `sqlite3 .backup` ile cron'lu tutarlı yedek, env var referans tablosu, request-id/health/log örnekleri, güvenlik kontrol listesi.
- [x] **README genişletmesi**: özellik tablosu, mermaid mimari diyagramı, 5-süreçli dev workflow tablosu, tüm script'ler, backend + api-runtime env referansı, badge'ler (CI, node, tests), profesyonelleşme paketi özeti.
- [x] **GitHub Actions CI**: `.github/workflows/ci.yml` — Node 20 + 22 matrix (ubuntu-latest), concurrency cancel, npm cache (root + 5 workspace lockfile), sırayla `npm ci` × 6 → build (runtime-core → sdk → backend → api-runtime) → frontend lint + build → backend test + api-runtime test. Eski backend-only `backend/.github/workflows/ci.yml` kaldırıldı. Root'a `test:all` ve `lint` script'leri eklendi.
- [x] **Lint hijyen pass**: `react-hooks/set-state-in-effect` ve `preserve-caught-error` `error`. `react-hooks/incompatible-library` TanStack Table/Virtualizer yüzünden `warn` kalır (kütüphane refs’i stabilize edilemez).
- [x] **Backend test kapsamı**: 3 yeni test dosyası + 13 yeni test eklendi (toplam **68 backend testi** + 4 api-runtime).
  - `backend/tests/relations-cascade.test.ts` (5 test): relation list/delete, **kolon silindiğinde ilişki cascade**, **tablo silindiğinde kolonlar + indexler cascade**, **proje silindiğinde tüm alt kaynaklar (snapshot dahil) cascade**.
  - `backend/tests/snapshot-restore-edge.test.ts` (5 test): 404 on unknown snapshot, original project untouched after restore, **restore preserves snapshot shape even after schema edits** (yeni kolon yok olur, yeni satır görünmez), aynı snapshot birden çok kez restore edilebilir, silinen snapshot için restore 404.
  - `backend/tests/request-id.test.ts` (3 test): `x-request-id` header otomatik üretimi, client-supplied id'nin echo'lanması, her istek için yeni id.
  - **Bug fix**: `backend/src/db/sqlite.ts` ve `api-runtime/src/db.ts` — SQLite bağlantısı açıldığında `PRAGMA foreign_keys = ON` eksikti; eklendi. Mevcut FK CASCADE tanımları (002, 007 migration'larında) bu sayede ilk defa gerçekten devreye girdi.
- [x] **Structured logging (pino + request-id)**: Backend ve api-runtime'a `pino` + `pino-http` + `pino-pretty` (dev-only) entegre edildi. Yeni modüller: `backend/src/shared/logger.ts`, `api-runtime/src/logger.ts`. `httpLogger`:
  - Her istek için `x-request-id` üretir veya client'tan gelen değeri korur; response header'a yansıtır (CORS `exposedHeaders`'a eklendi).
  - Status koda göre log seviyesi: 5xx → error, 4xx → warn, diğer → info.
  - `Authorization` ve `x-api-key` / `x-api-client-token` header'ları redact edilir.
  - `env.logLevel` resolver'ı: `LOG_LEVEL` env > NODE_ENV=test → silent > NODE_ENV=production → info > default → debug. Test çıktıları artık temiz.
  - Üretimde JSON, dev'de `pino-pretty` tek satır renkli format. `console.log`/`console.error` kullanımı server bootstrap'inden temizlendi.
  - `morgan` import'ları kaldırıldı (codegen şablonundaki Express çıktısı hâlâ morgan kullanır; canlı uygulamalar artık pino).

---

## 5. Dokümantasyon ve dağıtım

- [x] **README genişletme**: ekran görüntüleri, mimari diyagramı, deployment notları (PM2/systemd).
- [x] **`@dbcreate/client` README + örnekler** ve npm yayın hazırlığı (versiyonlama, `prepublishOnly`).
- [x] **Self-hosting kılavuzu**: tek dosyalı SQLite + nginx reverse proxy örneği.

---

## 6. Ek özellikler (orta vade)

- [x] **Onboarding wizard** ilk girişte otomatik açılma + ipucu turu: hiç proje yoksa kullanıcı/anon scope'a göre wizard otomatik açılır (`dbcreate.onboarded.*`). Proje oluşunca ProjectsPage'de hızlı başlangıç rehberi kartı görünür; proje→şema→satır→export akışını özetler, wizard'ı tekrar açar ve kullanıcı gizlerse `dbcreate.gettingStarted.dismissed.*` ile kalıcı kapanır.
- [x] **Tablo şablonu kütüphanesi**: yeni `user_table_templates` SQLite tablosu (006 migration) + `user_id` scope'lu CRUD endpoint'leri (`GET/POST/DELETE /api/user-templates`) + `POST /api/projects/:projectId/tables/from-user-template/:templateId` ile tablo+kolon+indeks atomik oluşturma. Şablon hem mevcut bir tablodan (`sourceProjectId`+`sourceTableId`) hem de doğrudan schema gönderilerek oluşturulabilir. Frontend ProjectDetailPage'de sidebar'da "Şablondan oluştur" butonu (LibraryBig) ile kullanıcı şablonlarını listeleyen+silen+uygulayan dialog; tablo başlığında "Şablon olarak kaydet" (BookmarkPlus) ile aktif tablonun yapısını ad+açıklama ile kaydeden dialog. SDK'da `client.userTemplates.list/create/delete/applyToProject` + `UserTemplate` tipleri. 6 backend testi eklendi.
- [x] **Veri import**: tek tabloya hedefli CSV/JSON import. RowsPage import dialog'u artık dosya (`.csv`/`.tsv`/`.txt`/`.json`) ya da yapıştırılan metni format-otomatik algılar. JSON için array veya tek nesne kabul edilir; tip dönüşümü (int/bool/json) string ya da typed değerler için ortak. UI'da algılanan format rozeti, JSON modunda ayraç seçici otomatik gizlenir; eşleşen kolon listesi ve eksik zorunlu kolon uyarısı her iki format için ortak çalışır.
- [x] **Daha fazla dil** (DE/ES) — altyapı hazır, sadece sözlük eklemek gerekir.

---

## 7. REST API Create (Yeni ana faz)

DBCreate projelerinden yönetilebilir REST API üretme/sunma sistemi. Studio yönetim API'sinden bağımsız çalışan ama aynı monorepo + aynı SQLite üzerinden çalışan bağlı bir runtime. İki aşamalı:

### Faz 1: Dinamik runtime (öncelik)

- [x] **Plan dokümanı**: `.cursor/plans/rest_api_create_*.plan.md` — kapsam, mimari, DB tabloları, auth modeli, faz 1/faz 2 iş planı kayıt altında.
- [x] **DB tabloları (007 migration)**: `api_projects`, `api_clients`, `api_users`, `api_user_tokens`, `api_roles`, `api_user_roles`, `api_client_roles`, `api_permissions`, `api_audit_logs`.
- [x] **Studio backend yönetim modülü** (`backend/src/modules/apiRuntime/`): runtime config + client tokenları + kullanıcılar + roller + izinler + audit + OpenAPI/codegen endpoint'leri.
- [x] **Shared runtime core** (`packages/runtime-core/`): types, validation, permission, query parser ve OpenAPI generator (CRUD/auth/codegen tarafından paylaşılır).
- [x] **`api-runtime` uygulaması**: ayrı port (default 3100), public `/p/:slug/:table` CRUD + `/p/:slug/auth/login,refresh` + `/p/:slug/me` + JWT + API client token + audit middleware.
- [x] **Runtime OpenAPI generator**: proje şemasından runtime spec; Studio panelinden (`GET /api/projects/:projectId/rest-api/openapi.json`) ve public `/openapi/:slug.json` üzerinden erişilir. Swagger UI `GET /docs/:slug`, Postman v2.1 `GET /postman/:slug.json` ve Studio `GET /api/projects/:projectId/rest-api/postman.json`.
- [x] **SDK + Frontend yönetim paneli**: SDK `restApi` namespace; yeni rota `/projects/:projectId/rest-api` ve `ProjectDetailPage` sol nav linki; durum/clients/users/roller/permissions/endpoint'ler/audit kartları.
- [x] **Testler**: management endpoint'leri (`backend/tests/api-runtime-management.test.ts` 10/10), runtime CRUD + auth + permission + docs (`api-runtime/tests/runtime-crud.test.ts` 7/7), OpenAPI ve codegen scaffold testleri. Publish SQL: `backend/tests/publish.test.ts`, DDL: `backend/tests/sqlite-ddl.test.ts`.
- [x] **Yayınlanmış gerçek tablolar (0.9.1)**: REST enable → `pub_{slug}__{tablo}` DDL + `rows_meta` kopyası; Studio Rows ve api-runtime SQL; unpublish silmez; codegen ZIP aynı kolon DDL.

### Faz 2: Code generator (sonraki)

- [x] **Generator modülü** (`backend/src/modules/codegen/codegen.service.ts`): node-express çıktısı; package.json + tsconfig + .env.example + .gitignore + README + öngörülmüş `openapi.json` (runtime-core'dan) + `src/env.ts` + `src/db.ts` (SQLite DDL + WAL) + `src/auth.ts` (x-api-key/Bearer) + `src/schema.ts` (zod create/update/query schema + encode/decode helpers) + `src/server.ts` + `src/routes/index.ts` + her tablo için `src/routes/{table}.routes.ts` (list/read/create/update/delete + sort/limit/offset/fields).
- [x] **ZIP indirme + SDK**: `GET /api/projects/:id/rest-api/codegen?format=zip` (jszip ile streaming arşiv). SDK `client.restApi.codegen.result/zipUrl/downloadZip` metodları + `RestApiCodegenResult/RestApiCodegenStack/RestApiCodegenFile` tipleri.
- [x] **Frontend code generator kartı**: `RestApiPage` içinde `CodegenCard` — stack seçimi + önizleme yenile + dosya listesi (boyut bilgisi ile) + ZIP indirme + i18n anahtarları.
- [x] **Generated project kalite kapısı**: `backend/scripts/codegen-quality-gate.ts` betiği üretilen projeyi geçici klasöre yazıp `npm install && npm run build`'i çalıştırır; node-express çıktısı bu kapıyı geçti (250 paket kuruldu, `tsc` temiz). `backend/tests/codegen.test.ts` 5 testle dosya yapısı, içerik (zod, SQL DDL, auth) ve ZIP'i doğrular.

---

## 8. Admin Panel Create (Yeni ana faz)

DBCreate projelerinden yönetilebilir Admin Panel üretme/sunma sistemi. REST API Create modeliyle paralel: önce dinamik runtime, sonra code generator. Plan dokümanı: `docs/admin-panel-create.md`.

### Faz 1: Backend admin config (öncelik)

- [x] **Plan dokümanı**: `docs/admin-panel-create.md` — kapsam, mimari, DB tabloları, runtime akışı, faz 1-5 iş planı.
- [x] **DB tabloları (009 migration)**: `admin_projects`, `admin_resources`, `admin_field_overrides` — proje silinince cascade temizlik, slug unique, table/column FK'leri.
- [x] **Studio backend yönetim modülü** (`backend/src/modules/adminRuntime/`): config + resource + field override CRUD + bootstrap (idempotent, proje şemasından default resource üretimi) + public manifest endpoint (`/api/admin-public/:slug/manifest`).
- [x] **SDK**: `client.adminPanel` namespace + `AdminPanelProject` / `AdminResource` / `AdminFieldOverride` / `AdminFieldOverrideInputType` tipleri.
- [x] **Testler**: `backend/tests/admin-runtime-management.test.ts` 10/10 yeşil — config CRUD, bootstrap idempotent, resource CRUD, field override upsert/list/delete, kolon→kaynak doğrulaması, slug çakışması (409), kullanıcı izolasyonu, proje silinince cascade, public manifest enable/disable durumu.

### Faz 2: admin-core paketi

- [x] **Shared admin core** (`packages/admin-core/`): ESM build, runtime-bağımsız tipler + `buildResourceFields` (schema + override → form field), `inferInputType` (kolon tipi/isim heuristic'i + relation), `canPerform` (RBAC guard). 14/14 vitest yeşil.

### Faz 3: admin-runtime uygulaması

- [x] **`admin-runtime/` uygulaması**: Vite + React 19 + Tailwind v4 + TanStack Query, default port 3200. Rotalar: `/a/:slug/login`, `/a/:slug` (dashboard), `/a/:slug/resources/:tableName` (list + pagination + delete), `/a/:slug/resources/:tableName/new` (create form), `/a/:slug/resources/:tableName/:rowId` (edit form). FieldInput tüm input tiplerini destekler (text/textarea/number/boolean/date/datetime/email/url/password/json/select/relation). Relation seçici hedef tablodan ilk 200 satırı çekip etiket kolonu otomatik bulur. JWT localStorage'da slug-scope'lu saklanır. Build: 291KB JS / 90KB gzip.

### Faz 4: Studio yönetim paneli

- [x] **Frontend**: `/projects/:projectId/admin-panel` rotası + `ProjectDetailPage` sol nav linki (`LayoutDashboard` ikonu). `AdminPanelPage.tsx` — durum kartı (Switch + title/slug/description), önizleme URL'ı (3200 portuna deduce), "Tablolardan üret" butonu, resource satırları (visible toggle + label/icon/sortOrder edit + delete), genişletilebilir field override editörü (kolon başına label/inputType/helpText/visibleInList/Form/required tri-state). Toast'lar + invalidasyon tam entegre.
- [x] **i18n TR/EN**: 35+ yeni anahtar (`adminPanel.*`, `common.back`, `common.reset`).

### Faz 5: Code generator

- [x] **Generator modülü** (`backend/src/modules/adminCodegen/adminCodegen.service.ts`): React + Vite + Tailwind v4 + TanStack Query + React Router scaffold. Üretilen 27 dosya: `package.json`, 3x tsconfig, `vite.config.ts`, `index.html`, `.env.example`, `.gitignore`, `README.md`, `src/main.tsx`, `src/index.css`, `src/App.tsx`, `src/lib/{config,auth,types,studioClient,runtimeClient,mappers}.ts`, `src/components/{Shell,RequireAuth,FieldInput}.tsx`, `src/pages/{Login,Dashboard,ResourceList,ResourceCreate,ResourceEdit}Page.tsx`. `config.ts`'e proje slug'ı default fixed slug olarak gömülür; tüm input tipleri + relation seçici + slug-scope'lu JWT auth standalone projede çalışır.
- [x] **ZIP indirme**: `GET /api/projects/:projectId/admin-panel/codegen?stack=react-vite&format=json|zip` (JSZip + DEFLATE level 6, root klasör `{slug}-admin-react-vite/`). SDK `client.adminPanel.codegen.result/zipUrl/downloadZip` + `AdminPanelCodegenResult/Stack/File` tipleri.
- [x] **Frontend kod üretici kartı**: `AdminPanelPage`'te `AdminCodegenCard` — stack seçici, önizleme yenile, dosya listesi (boyut bilgisi ile), ZIP indir, toast geri bildirim, 15+ yeni i18n anahtarı (`adminPanel.codegen.*`).
- [x] **Kalite kapısı**: `backend/scripts/admin-codegen-quality-gate.ts` + `backend/package.json`'da `codegen:quality-gate:admin` script'i. `backend/tests/admin-codegen.test.ts` 6/6 yeşil — dosya yapısı (27 dosya), `package.json` bağımlılıkları, `config.ts`'e gömülü slug, auth/runtime client içerikleri, ZIP imzası (PK header) + içerik doğrulaması, bilinmeyen stack reddi.

---

## 9. Uzun vade

- [ ] ~~**Masaüstü paketi (Tauri)**~~ — **yok.** Ürün lokal/self-host tarayıcı; Tauri bu yol haritasında kapalı.
- [x] **GraphQL Studio UI** — `POST /api/projects/:id/graphql` + Studio query yüzeyi (deneysel, REST öncelikli).
- [x] **Multi-user collaboration**: aynı projede birden fazla kullanıcı + rol (RBAC).
  - Mevcut `project_members` tablosu + `requireProjectRole` middleware tüm route'lara bağlandı.
  - SDK: `ProjectMember`, `ProjectRole` tipleri + `client.members` namespace (list/get/add/updateRole/remove).
  - Frontend: `MembersPage` — e-posta ile davet, rol yönetimi (admin/editor/viewer), üye çıkarma. Sidebar link.
  - Role protection: admin → member/plugin/webhook/external/rest-api/admin-panel CRUD; editor → schema/row/snapshot/view write; viewer → read-only.
- [x] **Plugin sistemi**: kullanıcı tanımlı validator/transform fonksiyonları.
  - Mevcut `plugins` tablosu + vm.Sandbox executor korundu.
  - Yeni hook: `"afterRead"` — `getRowById` ve `listRows` sonrası tetiklenir, transform edebilir.
  - Bulk operations webhook/WS desteği: `bulkInsertRows` ve `bulkDeleteRows` artık afterInsert/afterDelete plugin'leri + webhook + broadcast çalıştırır.
  - SDK: `Plugin`, `PluginHook` tipleri + `client.plugins` namespace (list/get/create/update/delete).
  - Frontend: `PluginsPage` — CRUD dialog, hook seçimi, aktif/pasif toggle, sıralama, kod editörü. Sidebar link.

---

## 10. 2.0 — gerçek SQL tabloları (SQLite çekirdek 0.9.1’de)

- [x] **Publish = REST enable:** şemadan SQLite `CREATE TABLE` (`pub_{slug}__{tablo}`), `rows_meta` satır kopyası.
- [x] **Yayınlanmış proje:** Studio Rows ve `api-runtime` fiziksel SQL okur/yazar (çift kaynak yok).
- [x] **Unpublished:** `rows_meta.data_json` duruyor.
- [x] **ALTER ADD COLUMN**; tip/NULL kayması recreate uyarısı (SQLite `ALTER COLUMN` yok).
- [x] **Doctor** `--init` (API_KEY / DATA_KEY, port).
- [x] **İsteğe bağlı Postgres runtime** (`DATABASE_URL`) — Studio + api-runtime; SQLite default. Codegen ZIP SQLite kalır.
- [x] **Plugin worker isolate** — `worker_threads` + vm; `PLUGIN_ENABLED=false` kill switch.

Ayrıntı: [docs/plan-2.0-real-tables.md](docs/plan-2.0-real-tables.md).

Tauri, çok kiracılı SaaS, kanban/takvim/AI: yok.

---

## Çalışma şekli

- Her PR/commit grubu yukarıdaki tek bir madde olmalı.
- UI değişikliklerinden sonra `npm run build:frontend` ve lint zorunlu.
- Backend değişikliklerinden sonra `npm test` zorunlu.
- i18n metinleri **mutlaka** TR ve EN sözlüklerine birlikte eklenir; eksik anahtar `MessageKey` union’ı sayesinde derleme zamanında yakalanır.
