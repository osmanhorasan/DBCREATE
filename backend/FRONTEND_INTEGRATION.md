# Desktop UI - API Entegrasyon Rehberi

Bu dokuman, masaustu uygulamanin lokal API ile nasil konusacagini adim adim anlatir.

## 1) Temel Baglanti Bilgisi

- Base URL: `http://127.0.0.1:3000`
- Tum isteklerde header:
  - `x-api-key: <API_KEY>`
  - `Content-Type: application/json`

Not: `API_KEY` degeri backend tarafinda `.env` dosyasindaki `API_KEY` ile ayni olmalidir.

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
