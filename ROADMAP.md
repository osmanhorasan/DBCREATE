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

- [ ] **API Key yönetimi UI**: oluştur/listele/iptal et. NOT: Mevcut `app.ts` tek statik `API_KEY` env'i ile çalışıyor — kullanıcı bazlı PAT/multi-key sistemi için yeni `api_keys` tablosu, hashed lookup, key middleware revizyonu ve audit entegrasyonu gerekir; özelleşmiş bir madde olarak ayrıca planlanacak.
- [x] **Audit istatistikleri özet kartı**: yeni `GET /api/audit/stats?windowDays=&topN=` endpoint'i; `AuditStatsPanel` ile bugünkü/24s/N gün toplam, top action, top resource, günlük dağılım sparkbars ve action/resource breakdown bar'ları. SDK'da `client.audit.stats()` + `AuditStats` tipi.
- [x] **Şema diff & migration üretimi**: yeni `GET /api/projects/:projectId/snapshots/:snapshotId/diff?compareTo=current|<otherSnapshotId>&dialect=sqlite|postgres|mysql` endpoint'i. Schema diff hesabı isim bazlı eşleme ile (tablolar/kolonlar/indeksler/relations); kolon değişikliklerinde `type/nullable/isPrimary/isUnique/defaultValue` izlenir. Migration üretici SQLite/Postgres/MySQL için uygun ALTER stratejilerini seçer (SQLite kolon değişikliğinde uyarı + recreate önerisi). Frontend SnapshotsPage'de "Karşılaştır" butonu, dialog içinde kıyas/dialect seçimi, eklenen/silinen/değişen tablolar+kolonlar+indeksler+relations için renkli rozet listesi, üretilen SQL için kopyala/indir butonları, uyarı paneli. SDK'da `client.snapshots.diff(projectId, id, { compareTo, dialect })` + `SnapshotDiffResult` tipleri. Backend testleri (4 case) eklendi.
- [x] **Konfigürasyon dışa aktarımı**: OpenAPI 3.0 spec ve Postman v2.1 koleksiyonu üretimi. Yeni `GET /api/docs/openapi.json` ve `GET /api/docs/postman.json` endpoint'leri (API key gerektirmez, `?download=true` ile attachment); Postman generator `baseUrl/apiKey/token` değişkenleri + path/query parametre eşlemesi yapar. SettingsPage'de "API dokümantasyonu" kartı: Swagger UI'ı yeni sekmede aç, OpenAPI/Postman koleksiyonunu indir, URL kopyala. SDK'da `client.docs.openapiUrl/postmanUrl/swaggerUrl/fetchOpenapi/fetchPostman`.

---

## 3. Performans ve büyük veri desteği

- [ ] **RowsPage virtualized scrolling** (TanStack Virtual) — 10k+ satır performansı.
- [x] **Tip-bazlı kolon filtreleri**: `frontend/src/lib/filterOps.ts` ile tipine göre operatör listesi (text/number/bool/date/datetime/json), tipine uygun value input (number, date, datetime-local, true/false select). Field değiştiğinde geçersiz operatör otomatik default'a düşer; `isNull/isNotNull` value alanını gizler.
- [ ] **Server-side pagination optimizasyonları** (mevcut LIMIT/OFFSET üstüne keyset pagination opsiyonu).
- [x] **ER görünümü zoom/pan + minimap**: RelationsPage ER canvas artık boş alanda sürükleyerek pan, mouse wheel ve +/- butonlarıyla zoom, "Sığdır" ve "Görünümü sıfırla" kontrolleri, kalıcı viewport state (`dbcreate.er.view.*`) ve sağ alt minimap destekli. Kart sürükleme koordinatları zoom/pan altında doğru çalışır.

---

## 4. Test ve CI/CD

- [ ] **Frontend smoke testleri**: Vitest + React Testing Library — store’lar, `useT`, AppShell render.
- [ ] **Playwright e2e**: login → proje oluştur → tablo → satır akışı.
- [ ] **GitHub Actions CI**: `lint + tsc + build + backend test` matrix (Node 20/22).
- [ ] **Backend test kapsamı**: relations cascade, snapshot restore edge case’leri.

---

## 5. Dokümantasyon ve dağıtım

- [ ] **README genişletme**: ekran görüntüleri, mimari diyagramı, deployment notları (PM2/systemd).
- [ ] **`@dbcreate/client` README + örnekler** ve npm yayın hazırlığı (versiyonlama, `prepublishOnly`).
- [ ] **Self-hosting kılavuzu**: tek dosyalı SQLite + nginx reverse proxy örneği.

---

## 6. Ek özellikler (orta vade)

- [x] **Onboarding wizard** ilk girişte otomatik açılma + ipucu turu: hiç proje yoksa kullanıcı/anon scope'a göre wizard otomatik açılır (`dbcreate.onboarded.*`). Proje oluşunca ProjectsPage'de hızlı başlangıç rehberi kartı görünür; proje→şema→satır→export akışını özetler, wizard'ı tekrar açar ve kullanıcı gizlerse `dbcreate.gettingStarted.dismissed.*` ile kalıcı kapanır.
- [x] **Tablo şablonu kütüphanesi**: yeni `user_table_templates` SQLite tablosu (006 migration) + `user_id` scope'lu CRUD endpoint'leri (`GET/POST/DELETE /api/user-templates`) + `POST /api/projects/:projectId/tables/from-user-template/:templateId` ile tablo+kolon+indeks atomik oluşturma. Şablon hem mevcut bir tablodan (`sourceProjectId`+`sourceTableId`) hem de doğrudan schema gönderilerek oluşturulabilir. Frontend ProjectDetailPage'de sidebar'da "Şablondan oluştur" butonu (LibraryBig) ile kullanıcı şablonlarını listeleyen+silen+uygulayan dialog; tablo başlığında "Şablon olarak kaydet" (BookmarkPlus) ile aktif tablonun yapısını ad+açıklama ile kaydeden dialog. SDK'da `client.userTemplates.list/create/delete/applyToProject` + `UserTemplate` tipleri. 6 backend testi eklendi.
- [x] **Veri import**: tek tabloya hedefli CSV/JSON import. RowsPage import dialog'u artık dosya (`.csv`/`.tsv`/`.txt`/`.json`) ya da yapıştırılan metni format-otomatik algılar. JSON için array veya tek nesne kabul edilir; tip dönüşümü (int/bool/json) string ya da typed değerler için ortak. UI'da algılanan format rozeti, JSON modunda ayraç seçici otomatik gizlenir; eşleşen kolon listesi ve eksik zorunlu kolon uyarısı her iki format için ortak çalışır.
- [ ] **Daha fazla dil** (DE/ES) — altyapı hazır, sadece sözlük eklemek gerekir.

---

## 7. Uzun vade

- [ ] **Masaüstü paketi** (Tauri tercih) — tek tıkla kurulan offline app.
- [ ] **Multi-user collaboration**: aynı projede birden fazla kullanıcı + rol (RBAC).
- [ ] **Plugin sistemi**: kullanıcı tanımlı validator/transform fonksiyonları.

---

## Çalışma şekli

- Her PR/commit grubu yukarıdaki tek bir madde olmalı.
- UI değişikliklerinden sonra `npm run build:frontend` ve lint zorunlu.
- Backend değişikliklerinden sonra `npm test` zorunlu.
- i18n metinleri **mutlaka** TR ve EN sözlüklerine birlikte eklenir; eksik anahtar `MessageKey` union’ı sayesinde derleme zamanında yakalanır.
