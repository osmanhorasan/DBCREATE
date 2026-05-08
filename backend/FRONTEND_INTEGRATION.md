# Desktop UI - API Entegrasyon Rehberi

Bu dokuman, masaustu uygulamanin lokal API ile nasil konusacagini adim adim anlatir.

## 1) Temel Baglanti Bilgisi

- Base URL: `http://127.0.0.1:3000`
- Tum isteklerde header:
  - `x-api-key: <API_KEY>`
  - `Content-Type: application/json`
  - (Opsiyonel) `Authorization: Bearer <token>` -> kullanici scope'u

Not: `API_KEY` degeri backend tarafinda `.env` dosyasindaki `API_KEY` ile ayni olmalidir. Token gonderilmediginde anonim mod calisir; bu modda olusturulan projeler herhangi bir kullaniciya bagli degildir.

---

## 1.1) Auth (Cok Kullanicili Mod)

Kullanici bazli proje izolasyonu icin auth uclari:

- `POST /api/auth/register` -> `{ email, password }` (min 8 karakter)
  - Cevap: `{ user, token, expiresAt }`
- `POST /api/auth/login` -> `{ email, password }`
  - Cevap: `{ user, token, expiresAt }`
- `POST /api/auth/refresh` -> Bearer token gonderin, eskisi gecersiz olur ve yeni token doner
- `POST /api/auth/logout` -> Bearer token gonderin, ilgili token gecersiz olur
- `GET /api/auth/me` -> aktif token sahibinin profili

Token TTL'i `.env` icindeki `TOKEN_TTL_SECONDS` ile ayarlanabilir (varsayilan 30 gun). Surenin dolmasina yakin UI'da `refresh` cagrisi yapip yeni tokeni saklayin.

Tokeni `Authorization: Bearer <token>` header'i olarak ekleyin. Bu header gonderilirse:

- `GET /api/projects` sadece o kullaniciya ait projeleri dondurur
- `POST /api/projects` projeyi o kullaniciya bagli olarak olusturur
- Diger kullanicilarin projelerine ulasmak `404` doner

Token yokken (sadece `x-api-key`) anonim projeler (`user_id IS NULL`) gorunur ve olusturulur. Bu sayede tek kullanicili masaustu uygulamasi token'siz de calisabilir.

---

## 2) On Yukleme (App Acilisinda)

Uygulama acilinca su sirayla ilerleyin:

1. `GET /health` ile servis ayakta mi kontrol et
2. `GET /api/projects` ile son projeleri getir
3. Kullanici proje secmezse yeni proje olustur

---

## 3) Ana Is Akisi

## 3.1 Proje Olusturma

### Istek
`POST /api/projects`

```json
{
  "name": "CRM Projesi"
}
```

### Beklenen Cevap
`201`

```json
{
  "ok": true,
  "data": {
    "id": "uuid",
    "name": "CRM Projesi",
    "created_at": "ISO",
    "updated_at": "ISO"
  }
}
```

---

## 3.2 Tablo Olusturma

### Istek
`POST /api/projects/:projectId/tables`

```json
{
  "name": "users"
}
```

---

## 3.3 Kolon Olusturma

### Istek
`POST /api/projects/:projectId/tables/:tableId/columns`

```json
{
  "name": "email",
  "type": "string",
  "nullable": false,
  "isUnique": true
}
```

### Destekli `type` degerleri
- `string`
- `text`
- `int`
- `bigint`
- `decimal`
- `bool`
- `date`
- `datetime`
- `json`
- `uuid`

Dinamik cekmek icin:
`GET /api/meta/types?dialect=mysql|postgres|sqlite`

Relation action secenekleri icin:
`GET /api/meta/relation-actions`

Ornek relation olusturma:
`POST /api/projects/:projectId/tables/relations/all`

```json
{
  "sourceTableId": "uuid",
  "sourceColumnId": "uuid",
  "targetTableId": "uuid",
  "targetColumnId": "uuid",
  "onDeleteAction": "CASCADE",
  "onUpdateAction": "NO ACTION"
}
```

---

## 3.4 Veri (Row) Ekleme

### Istek
`POST /api/projects/:projectId/tables/:tableId/rows`

```json
{
  "data": {
    "email": "test@example.com",
    "is_active": true
  }
}
```

API, kolon semasina gore tip dogrular; uyumsuzsa `400` doner.

---

## 3.6 Index Olusturma

### Istek
`POST /api/projects/:projectId/tables/:tableId/indexes`

```json
{
  "name": "idx_users_email",
  "columnIds": ["uuid-column-id"],
  "isUnique": true
}
```

---

## 3.5 Veri Listeleme

### Istek
`GET /api/projects/:projectId/tables/:tableId/rows?limit=50&offset=0&sortBy=email&sortDir=asc&filterField=email&filterOp=contains&filterValue=test`

### Cevap
`meta` alani pagination bilgisi verir:
- `total`
- `limit`
- `offset`
- `hasNext`

Destekli filtre operatorleri:
- `eq`, `ne`
- `contains`, `startsWith`, `endsWith`
- `gt`, `gte`, `lt`, `lte`

## 3.5.1 Coklu Kosullu Arama (`POST /rows/search`)

Daha karmasik filtreler icin (AND/OR ic ice, coklu sort) bu uctan istek at.

### Istek
`POST /api/projects/:projectId/tables/:tableId/rows/search`

```json
{
  "limit": 50,
  "offset": 0,
  "sort": [
    { "field": "score", "dir": "desc" },
    { "field": "email", "dir": "asc" }
  ],
  "filter": {
    "logic": "and",
    "conditions": [
      { "field": "is_active", "op": "eq", "value": true },
      {
        "logic": "or",
        "conditions": [
          { "field": "email", "op": "contains", "value": "test" },
          { "field": "score", "op": "gte", "value": 80 }
        ]
      }
    ]
  }
}
```

Desteklenen operatorler: `eq`, `ne`, `contains`, `startsWith`, `endsWith`, `gt`, `gte`, `lt`, `lte`, `in` (value: array), `isNull`, `isNotNull` (value gerekmez).

`logic` her dugumde `"and"` veya `"or"` olabilir; gruplar ic ice yazilabilir.

---

## 4) Export Akisi

## 4.1 JSON Export

`GET /api/projects/:projectId/export/json`

Kullaniciya proje yedegi/icerik onizleme gibi senaryolar icin uygundur.

## 4.2 SQL Export (JSON cevap)

`GET /api/projects/:projectId/export/sql?dialect=mysql&withData=true&dropIfExists=true`

Donen `data.sql` alanini dosyaya kaydedebilirsin.

## 4.2.1 CSV Export

`GET /api/projects/:projectId/export/csv`

Her tablo icin CSV metnini dizi halinde doner (`files[]`).

## 4.3 SQL Export (Direkt indirme)

`GET /api/projects/:projectId/export/sql?dialect=mysql&withData=true&download=true`

Bu modda API `application/sql` doner.

## 4.4 Stream Export (Buyuk veri)

Buyuk projelerde bellek kullanimini dusurmek icin streaming modu var:

- SQL stream:
  `GET /api/projects/:projectId/export/sql?dialect=postgres&withData=true&stream=true&download=true`
- CSV stream (tum tablolar):
  `GET /api/projects/:projectId/export/csv?stream=true&download=true`
- CSV stream (tek tablo):
  `GET /api/projects/:projectId/export/csv?stream=true&download=true&tableId=<uuid>`

Stream modunda backend `Transfer-Encoding: chunked` ile veriyi partlar halinde yazar (200 satir/iterasyon). Frontend dilersen `fetch` ile `body.getReader()` kullanip ilerlemeyi UI'da gosterebilir.

---

## 4.5 Bulk Row Insert

Buyuk veri girisleri icin tek istekte 5000'e kadar satir:

`POST /api/projects/:projectId/tables/:tableId/rows/bulk`

```json
{
  "rows": [
    { "name": "A", "stock": 1 },
    { "name": "B", "stock": 2 }
  ],
  "continueOnError": true
}
```

`continueOnError=true` ise hatali satirlari atlayip basariliylari yazar. `false` (varsayilan) ise tek bir satir bile bozuksa transaction rollback olur.

Cevap: `{ data: { inserted: [...], failed: [...] }, meta: { insertedCount, failedCount } }`

---

## 4.6 Backup / Restore (Tum Proje)

- `GET /api/projects/:projectId/backup` -> JSON yedek payload (tablolar, satirlar, indexler, relation'lar)
- `GET /api/projects/:projectId/backup?download=true` -> dosya indirme
- `POST /api/projects/restore` body: `{ payload, newName? }` -> yeni proje olusturur

Yedek `version: 1` formatinda. UI'da "yedek al" / "yedek yukle" butonlarinda dogrudan kullanilabilir.

---

## 4.7 Schema Snapshots

Proje icinde anlik kopyalar:

- `GET  /api/projects/:projectId/snapshots` -> liste
- `POST /api/projects/:projectId/snapshots` -> `{ name }` ile yeni snapshot
- `GET  /api/projects/:projectId/snapshots/:snapshotId` -> tek snapshot detayi (payload dahil)
- `DELETE /api/projects/:projectId/snapshots/:snapshotId`
- `POST /api/projects/:projectId/snapshots/:snapshotId/restore` -> snapshot'tan yeni proje olusturur

UI'da "schema versiyonu" ya da "geri al" butonlari icin uygundur.

---

## 4.8 Templates (Hazir Sablonlar)

- `GET /api/templates` -> `[{ key, name, description }]`
  - Mevcut: `blank`, `blog`, `crm`, `ecommerce`
- `POST /api/templates/projects/from-template` body: `{ template, name }` -> yeni proje olusturur

---

## 4.9 Audit Log

`GET /api/audit?limit=50&offset=0&projectId=...&resource=...&action=...`

Token zorunludur. Sadece kendi olaylarini gorursun: kim, ne zaman, hangi kaynaga ne yapti.

OpenAPI dokumani:
`GET /api/docs`

---

## 5) UI Durum Yonetimi Onerisi

UI tarafinda asagidaki yapilar tutulursa akici calisir:

- `selectedProjectId`
- `selectedTableId`
- `tables[]`
- `columnsByTableId`
- `rowsByTableId`
- `requestState` (`idle | loading | error | success`)
- `lastErrorMessage`

Form kaydetmelerinde optimistic update yerine ilk asamada server-truth modeli onerilir.

---

## 6) Hata Kodlari

- `400`: validation/tip hatasi
- `401`: api key hatali
- `404`: proje/tablo/alan/kayit bulunamadi
- `500`: beklenmeyen sistem hatasi

UI tarafinda `error` metnini toast veya inline message olarak gostermen yeterlidir.

---

## 7) Electron/Tauri Notu

Desktop app içinde API yerel çalışacaksa:

- Backend process uygulama acilisinda baslatilmali
- UI, backend hazir olmadan istek atmamalı (`/health` polling)
- App kapanirken backend process duzgun kapatilmalı

---

## 8) Minik Test Senaryosu (UI olmadan)

1. Proje ac
2. `users` tablosu ac
3. `id(uuid, pk)`, `email(string, unique)`, `is_active(bool)` kolonlarini ekle
4. 2 satir veri gir
5. `export/sql?dialect=postgres&withData=true` cagir
6. SQL cikisini dosyaya yaz ve kontrol et

Bu senaryo sorunsuzsa desktop entegrasyonu temelde hazirdir.

---

## 9) Hazir Smoke Test Scripti

Projede hazir script var:

- `scripts/smoke-test.ps1`
- npm komutu: `npm run smoke:ps`

Bu script otomatik olarak:
- health kontrol eder
- proje olusturur
- `users` ve `companies` tablolarini olusturur
- kolonlari ve relation (FK) kaydini ekler
- ornek verileri yazar
- PostgreSQL SQL export alir (`dropIfExists=true`)
- export SQL icinde `FOREIGN KEY` ve `ON DELETE CASCADE` oldugunu dogrular
- sonucu `tmp/` altina `.sql` olarak kaydeder

Opsiyonel parametre ile:

```powershell
powershell -ExecutionPolicy Bypass -File ./scripts/smoke-test.ps1 -BaseUrl "http://127.0.0.1:3000" -ApiKey "nocode-api-key-2026"
```

Backend otomatik ac/kapat modu:

```powershell
powershell -ExecutionPolicy Bypass -File ./scripts/smoke-test.ps1 -StartServer
```
