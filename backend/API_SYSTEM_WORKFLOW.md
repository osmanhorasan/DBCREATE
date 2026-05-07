# No-Code DB API Sistemi - Calisma ve Is Akisi Dokumani

## 1) Vizyon ve Hedef

Bu proje, kullanicinin kendi bilgisayarinda (masaustu uygulama) hicbir ek DB kurulumu yapmadan:

- tablo olusturmasi,
- tablo alanlari tanimlamasi,
- veri girip guncellemesi,
- ve en sonda istedigi veritabani turunde cikti almasi

icin tasarlanmis bir **lokal API sistemi**dir.

Temel prensip:
- Ic sistemde veri ve yapiyi bir **gömülü veritabani**nda (SQLite) tut.
- Kullanicidan gelen yapiyi hedef dialect'e cevirip export et (MySQL/PostgreSQL/SQLite vb.).

---

## 2) Mimari Yaklasim (Basit ve Saglam)

### 2.1 Bilesenler

1. **Desktop UI (ayri proje)**
   - Kullanici burada tablo, alan, veri islemlerini yapar.
   - Lokal API ile HTTP uzerinden haberlesir (`http://127.0.0.1:<port>`).

2. **Local API (bu proje)**
   - Node.js + TypeScript + Express
   - Sema yonetimi, veri yonetimi, export yonetimi.

3. **Storage Katmani**
   - SQLite dosyasi (kurulumsuz, tek dosya, portable).
   - Sistem metadata + kullanici verisi burada saklanir.

4. **Export Engine**
   - Canonical schema -> hedef SQL dialect.
   - Veri dahil SQL dump uretebilir.

### 2.2 Neden SQLite?

- Son kullaniciya ek kurulum gerektirmez.
- Masaustu uygulama dagitimina uygundur.
- Tek dosya yedeklenir/tasinir.
- Offline calisir, guven hissini artirir.

---

## 3) Cekirdek Konseptler

### 3.1 Canonical Type Sistemi

UI'dan gelen tipler ortak bir formatta tutulur:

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

Export asamasinda dialect map uygulanir:

- MySQL: `bool -> TINYINT(1)`, `json -> JSON`
- PostgreSQL: `bool -> BOOLEAN`, `json -> JSONB`
- SQLite: `bool -> INTEGER`, `json -> TEXT`

### 3.2 Iki Katmanli Veri Modeli

1. **Meta model** (sistemin kendi tablolari):
   - `projects`
   - `tables_meta`
   - `columns_meta`
   - `indexes_meta`
   - `relations_meta`

2. **Runtime data** (kullanici satirlari):
   - Baslangicta esnek olmak icin `rows_meta` (JSON) kullanilabilir.
   - Ileri asamada performans icin fiziksel runtime tablolari acilabilir.

---

## 4) Moduller ve Sorumluluklar

## 4.1 `project` Modulu
- Proje olustur/listele/guncelle/sil
- Her seyi proje bazli izole et

## 4.2 `schema` Modulu
- Tablo CRUD
- Kolon CRUD
- Index/FK tanimlama
- Sema dogrulama (isim kurallari, duplicate kontrol)

## 4.3 `data` Modulu
- Satir ekleme/guncelleme/silme/listeleme
- Basit filtre/siralama/pagination
- Tip uyumluluk kontrolu

## 4.4 `type-mapper` Modulu
- Canonical tip -> hedef DB tipi donusumu
- Dialect bazli default/nullable kurallari

## 4.5 `export` Modulu
- Sadece schema SQL
- Schema + data SQL dump
- JSON export
- (opsiyonel) CSV export

## 4.6 `security` Modulu
- Lokal token/API key
- Proje bazli yetki (ilerisi icin)
- Request validation (Zod)

---

## 5) API Tasarimi (MVP)

## 5.1 Project
- `POST /api/projects`
- `GET /api/projects`
- `GET /api/projects/:projectId`
- `DELETE /api/projects/:projectId`

## 5.2 Schema
- `POST /api/projects/:projectId/tables`
- `GET /api/projects/:projectId/tables`
- `PATCH /api/projects/:projectId/tables/:tableId`
- `DELETE /api/projects/:projectId/tables/:tableId`

- `POST /api/projects/:projectId/tables/:tableId/columns`
- `PATCH /api/projects/:projectId/tables/:tableId/columns/:columnId`
- `DELETE /api/projects/:projectId/tables/:tableId/columns/:columnId`

## 5.3 Data
- `POST /api/projects/:projectId/tables/:tableId/rows`
- `GET /api/projects/:projectId/tables/:tableId/rows?limit=50&offset=0`
- `PATCH /api/projects/:projectId/tables/:tableId/rows/:rowId`
- `DELETE /api/projects/:projectId/tables/:tableId/rows/:rowId`

## 5.4 Export
- `GET /api/projects/:projectId/export/sql?dialect=mysql&withData=true`
- `GET /api/projects/:projectId/export/json`
- `GET /api/meta/types?dialect=mysql`

---

## 6) Ornek Is Akisi (Uctan Uca)

1. UI `POST /projects` ile proje acar.
2. Kullanici tablo ekler (`users`).
3. Kolon ekler:
   - `id` (uuid, pk)
   - `email` (string, unique)
   - `is_active` (bool)
4. Kullanici row ekler.
5. API satiri validate edip kaydeder.
6. Kullanici "MySQL SQL cikti al" der.
7. API schema + data'yı MySQL syntaxina cevirip tek SQL olarak dondurur.

---

## 7) Dizin Yapisi Onerisi

```txt
src/
  app.ts
  server.ts
  config/
    env.ts
  db/
    sqlite.ts
    migrations/
  modules/
    project/
      project.routes.ts
      project.service.ts
      project.repo.ts
      project.schema.ts
    schema/
      schema.routes.ts
      schema.service.ts
      schema.repo.ts
      schema.schema.ts
    data/
      data.routes.ts
      data.service.ts
      data.repo.ts
      data.schema.ts
    export/
      export.routes.ts
      export.service.ts
      generators/
        mysql.generator.ts
        postgres.generator.ts
        sqlite.generator.ts
    types/
      mapper.ts
  shared/
    errors.ts
    response.ts
    validators.ts
```

---

## 8) Veri Modeli (MVP SQL Taslagi)

```sql
CREATE TABLE projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE tables_meta (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(project_id, name)
);

CREATE TABLE columns_meta (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  table_id TEXT NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  nullable INTEGER NOT NULL DEFAULT 1,
  is_primary INTEGER NOT NULL DEFAULT 0,
  is_unique INTEGER NOT NULL DEFAULT 0,
  default_value TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE rows_meta (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  table_id TEXT NOT NULL,
  data_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

---

## 9) Gelistirme Fazlari

## Faz 1 - Temel Omurga (1-2 gun)
- Express + TypeScript temiz iskelet
- SQLite baglantisi
- Migration sistemi
- Global error/validation middleware

## Faz 2 - Schema CRUD (2-3 gun)
- Proje + tablo + kolon endpointleri
- Kurallar:
  - Gecerli identifier
  - Ayni tabloda duplicate kolon yok
  - 1 tabloya 1 primary key min

## Faz 3 - Data CRUD (2-3 gun)
- Row CRUD
- Tip kontrolu
- Pagination + basit filtre

## Faz 4 - Export Engine (2-4 gun)
- SQL generator (MySQL/PostgreSQL/SQLite)
- JSON export
- withData secenegi

## Faz 5 - Sertlestirme (2 gun)
- Testler
- Logging
- Rate limit (opsiyonel)
- Dokumantasyon (OpenAPI)

---

## 10) Kalite Standartlari

- Request/response contract: Zod ile strict validation
- Her endpoint icin hata kodlari standart:
  - `400` validation
  - `404` bulunamadi
  - `409` conflict
  - `500` sistem hatasi
- Unit test:
  - type mapper
  - SQL generator
  - schema validator
- Integration test:
  - project -> table -> column -> row -> export tam akis

---

## 11) Riskler ve Cozumler

1. **Tip donusum uyumsuzlugu**
   - Cozum: Canonical type + kapsamli mapper testleri

2. **Buyuk export performansi**
   - Cozum: stream/bolumlu export, gerekirse background job

3. **Kirli schema (hatali isimler, conflict)**
   - Cozum: guclu validate + transaction

4. **Desktop guvenlik algisi**
   - Cozum: tum veri lokalde kalir, disa acik endpoint yok

---

## 12) Basari Kriterleri (MVP)

- Kullanici 5 dakikada proje acip tablo/alan/row ekleyebiliyor.
- Tek tikla MySQL/PostgreSQL/SQLite SQL cikti alabiliyor.
- Kurulumda harici DB gerekmiyor.
- Export edilen SQL en az bir ornek DB'de calisiyor.

---

## 13) Bu Dokuman Sonrasi Ilk Kodlama Adimi

1. `src/app.ts` + `src/server.ts` ayirimi
2. SQLite altyapisini kur
3. `projects` ve `tables_meta` icin ilk endpointleri ac
4. Sonra kolon ve row modullerine gec
5. En son export katmanini ekle

Bu sira ile ilerlenirse hizli, stabil ve bakimi kolay bir no-code DB API temelini kurmus oluruz.
