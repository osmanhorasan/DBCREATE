# Admin Panel Create Planı

> **Uygulama durumu (2026-05):** Faz 0–5 tamamlandı. Dinamik `admin-runtime`, Studio yönetim sayfası (`AdminPanelPage`) ve React/Vite code generator üretimi çalışır durumda. Açık kalan: `admin-runtime` için CI build/test adımı; admin-runtime UI'da `canPerform` ile buton gizleme (yetki şu an api-runtime JWT ile API katmanında).

## 1. Amaç

DBCreate Studio ile oluşturulan veritabanı şeması ve REST API projesi için,
otomatik yönetilebilir bir **Admin Panel** üretmek.

Bu yeni sistemin hedefi:

- Kullanıcının oluşturduğu tabloları otomatik algılayan bir admin arayüzü sunmak.
- CRUD ekranlarını, formları, filtreleri, ilişkili kayıt seçimlerini ve yetkileri şemadan üretmek.
- DBCreate ana projesine bağlı çalışmak ama ayrı bir proje olarak yönetilebilmek.
- REST API Create sistemi ile entegre olmak.
- İster dinamik runtime olarak çalışmak, ister ileride indirilebilir admin panel kodu üretmek.

Kısa isim önerisi:

**Admin Panel Create**

---

## 2. Ürün Tanımı

Admin Panel Create, DBCreate'de tanımlanan bir proje için otomatik admin panel oluşturur.

Örnek:

1. Kullanıcı DBCreate Studio'da `customers`, `orders`, `products` tablolarını oluşturur.
2. REST API Create ile bu proje için public API açar.
3. Admin Panel Create ile aynı proje için bir yönetim paneli açar.
4. Panel otomatik olarak:
   - Sol menüde tabloları gösterir.
   - Her tablo için listeleme ekranı oluşturur.
   - Satır ekleme/düzenleme/silme formu üretir.
   - Kolon tipine göre input seçer.
   - Relation alanlarında select/autocomplete gösterir.
   - Yetkiye göre butonları ve sayfaları gizler.

Bu sayede kullanıcı, kendi veritabanı için ayrı ayrı admin panel yazmak zorunda kalmaz.

---

## 3. En Kullanışlı Yaklaşım

İki fazlı yaklaşım önerilir.

### Faz 1: Dinamik Admin Runtime

Önce ayrı bir uygulama olarak çalışan dinamik admin panel yapılır.

Önerilen app:

```text
admin-runtime/
```

Bu uygulama DBCreate backend'den proje şemasını, tablo listesini, kolonları,
relation'ları ve admin panel ayarlarını okur. Sonra runtime olarak admin UI üretir.

Örnek URL:

```text
http://127.0.0.1:3200/a/:projectSlug
```

Avantaj:

- Hızlı geliştirilir.
- Her proje için ayrı kod üretmeye gerek kalmaz.
- Şema değişince panel otomatik güncellenebilir.
- REST API Create ile aynı yönetim mantığına oturur.

### Faz 2: Admin Panel Code Generator

Sonra kullanıcı isterse bu admin paneli kaynak kod olarak indirebilir.

Örnek çıktı:

```text
generated-admin/
├─ package.json
├─ vite.config.ts
├─ src/
│  ├─ App.tsx
│  ├─ auth/
│  ├─ pages/
│  ├─ resources/
│  ├─ components/
│  └─ api/
└─ README.md
```

Avantaj:

- Kullanıcı paneli kendi sunucusuna bağımsız deploy edebilir.
- UI kodunu özelleştirebilir.
- Müşteri projesine özel admin panel teslim edilebilir.

---

## 4. Mimari

Önerilen monorepo genişlemesi:

```text
DBCREATE/
├─ backend/
│  └─ src/modules/adminRuntime/
├─ admin-runtime/
├─ packages/
│  ├─ admin-core/
│  ├─ runtime-core/
│  └─ sdk/
├─ frontend/
└─ docs/admin-panel-create.md
```

### backend/src/modules/adminRuntime

Studio içinden admin panel yönetim ayarlarını sağlar.

Sorumlulukları:

- Admin panel aktif/pasif durumu
- Panel slug yönetimi
- Menü ayarları
- Tablo görünürlük ayarları
- Kolon label/form/list ayarları
- Rol bazlı yetki ayarları
- Dashboard kart ayarları
- Tema/branding ayarları
- Admin panel URL ve publish durumu

### admin-runtime

Ayrı portta çalışan dinamik admin panel.

Varsayılan port:

```text
3200
```

Sorumlulukları:

- `/a/:projectSlug/login`
- `/a/:projectSlug`
- `/a/:projectSlug/resources/:tableName`
- `/a/:projectSlug/resources/:tableName/new`
- `/a/:projectSlug/resources/:tableName/:rowId`
- `/a/:projectSlug/settings`

### packages/admin-core

Admin panel üretim mantığının paylaşıldığı paket.

Sorumlulukları:

- Table schema -> resource config çevirici
- Column type -> form field mapper
- Column type -> table cell renderer
- Relation -> select/autocomplete mapper
- Permission -> UI guard mapper
- Admin navigation builder
- Form validation schema builder
- Dashboard schema builder

Bu paket hem `admin-runtime` hem de ileride code generator tarafından kullanılır.

---

## 5. Runtime Akışı

```mermaid
flowchart LR
  user["Admin kullanıcısı"] --> adminRuntime["admin-runtime :3200"]
  adminRuntime --> studioBackend["DBCreate backend :3000"]
  adminRuntime --> apiRuntime["api-runtime :3100"]
  studioBackend --> sqlite[("SQLite")]
  apiRuntime --> sqlite

  studioBackend --> schema["Proje şeması + admin config"]
  schema --> adminRuntime
  apiRuntime --> rows["CRUD data endpoints"]
  rows --> adminRuntime
```

Akış:

1. Admin kullanıcı `/a/:projectSlug` adresine gider.
2. `admin-runtime`, backend'den panel config ve proje şemasını alır.
3. Login gerekiyorsa auth ekranı açılır.
4. Başarılı login sonrası kaynak listesi oluşur.
5. Tablolar resource olarak gösterilir.
6. CRUD istekleri tercihe göre:
   - doğrudan Studio backend data endpoint'lerine, veya
   - REST API Create `api-runtime` endpoint'lerine gider.

Öneri:

İlk fazda Studio backend endpoint'leri kullanılsın. Böylece auth, user scope,
audit ve mevcut SDK daha kolay kullanılır.

İleride panel public deploy edilecekse `api-runtime` üzerinden çalıştırılabilir.

---

## 6. Admin Panel Config Modeli

Her DBCreate projesi için bir admin panel config'i olur.

Örnek:

```json
{
  "enabled": true,
  "slug": "crm-admin",
  "title": "CRM Admin",
  "description": "Customer management panel",
  "theme": {
    "primaryColor": "#2563eb",
    "logoUrl": null
  },
  "resources": [
    {
      "tableId": "customers-table-id",
      "tableName": "customers",
      "label": "Customers",
      "icon": "users",
      "visible": true,
      "list": {
        "columns": ["name", "email", "created_at"],
        "defaultSort": { "field": "created_at", "dir": "desc" },
        "pageSize": 25
      },
      "form": {
        "fields": ["name", "email", "phone", "status"],
        "layout": "single-column"
      },
      "permissions": {
        "list": true,
        "read": true,
        "create": true,
        "update": true,
        "delete": false
      }
    }
  ]
}
```

Bu config otomatik üretilebilir ama kullanıcı Studio içinde özelleştirebilir.

---

## 7. Veritabanı Tabloları

Önerilen migration:

```text
009_admin_runtime.sql
```

Tablolar:

### admin_projects

Admin panelin proje bazlı ana config'i.

```sql
CREATE TABLE admin_projects (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL UNIQUE,
  enabled INTEGER NOT NULL DEFAULT 0,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT,
  theme_json TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);
```

### admin_resources

Her tablo için panelde nasıl görüneceğini tutar.

```sql
CREATE TABLE admin_resources (
  id TEXT PRIMARY KEY,
  admin_project_id TEXT NOT NULL,
  table_id TEXT NOT NULL,
  label TEXT NOT NULL,
  icon TEXT,
  visible INTEGER NOT NULL DEFAULT 1,
  list_config_json TEXT,
  form_config_json TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (admin_project_id) REFERENCES admin_projects(id) ON DELETE CASCADE,
  FOREIGN KEY (table_id) REFERENCES tables_meta(id) ON DELETE CASCADE
);
```

### admin_field_overrides

Kolon bazlı label/input/visibility override'ları.

```sql
CREATE TABLE admin_field_overrides (
  id TEXT PRIMARY KEY,
  admin_resource_id TEXT NOT NULL,
  column_id TEXT NOT NULL,
  label TEXT,
  help_text TEXT,
  input_type TEXT,
  visible_in_list INTEGER,
  visible_in_form INTEGER,
  readonly INTEGER,
  required INTEGER,
  options_json TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (admin_resource_id) REFERENCES admin_resources(id) ON DELETE CASCADE,
  FOREIGN KEY (column_id) REFERENCES columns_meta(id) ON DELETE CASCADE
);
```

### admin_roles / admin_permissions

İlk fazda REST API Create rollerini yeniden kullanabiliriz.

Ama admin panel için ayrı UI yetkisi gerekirse:

```sql
CREATE TABLE admin_roles (
  id TEXT PRIMARY KEY,
  admin_project_id TEXT NOT NULL,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (admin_project_id) REFERENCES admin_projects(id) ON DELETE CASCADE
);

CREATE TABLE admin_permissions (
  id TEXT PRIMARY KEY,
  admin_role_id TEXT NOT NULL,
  resource_id TEXT NOT NULL,
  can_list INTEGER NOT NULL DEFAULT 1,
  can_read INTEGER NOT NULL DEFAULT 1,
  can_create INTEGER NOT NULL DEFAULT 0,
  can_update INTEGER NOT NULL DEFAULT 0,
  can_delete INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (admin_role_id) REFERENCES admin_roles(id) ON DELETE CASCADE,
  FOREIGN KEY (resource_id) REFERENCES admin_resources(id) ON DELETE CASCADE
);
```

Öneri:

İlk fazda ayrı admin role sistemi kurmak yerine REST API Create permission modelini
kullanmak daha pratik olur. Admin panel sadece bu yetkileri UI'a yansıtır.

---

## 8. UI Özellikleri

### 8.1 Login

Admin panel ayrı login ekranına sahip olur.

Seçenekler:

- Studio kullanıcıları ile login
- REST API runtime kullanıcıları ile login
- Sadece API key ile internal kullanım

Öneri:

İlk fazda Studio user session kullanılsın. Public admin panel deploy hedeflenirse
REST API runtime login de eklenir.

### 8.2 Dashboard

İlk ekranda otomatik dashboard:

- Toplam tablo sayısı
- Toplam kayıt sayısı
- Son eklenen kayıtlar
- Son audit event'leri
- En aktif tablolar
- API runtime durumu

### 8.3 Resource List Page

Her tablo için otomatik liste ekranı:

- Kolon visibility
- Tip bazlı filtreler
- Sıralama
- Pagination
- Search
- Bulk delete
- Export CSV
- Satır seçimi
- Relation column label gösterimi

### 8.4 Create/Edit Form

Kolon tipine göre otomatik input:

| DBCreate tipi | Admin input |
| ------------- | ----------- |
| `string`      | text input  |
| `text`        | textarea    |
| `int`         | number      |
| `decimal`     | decimal input |
| `bool`        | switch      |
| `date`        | date picker |
| `datetime`    | datetime input |
| `uuid`        | auto/manual uuid |
| `json`        | JSON editor textarea |
| relation      | select/autocomplete |

### 8.5 Relation Desteği

Örnek:

`orders.customer_id` -> `customers.id`

Admin formda `customer_id` çıplak UUID olarak değil:

```text
Customer seçiniz: [Acme Inc.]
```

şeklinde görünmeli.

İlk faz:

- Relation select
- Searchable autocomplete
- Display field seçimi (`name`, `title`, `email` gibi)

İleri faz:

- Inline relation create
- Nested detail panel
- Related records tab

### 8.6 Yetki Bazlı UI

Permission yoksa:

- Menüde resource gizlenir.
- Create butonu görünmez.
- Edit/Delete aksiyonları disable edilir.
- Backend yine yetki kontrolü yapar.

UI güvenlik için tek kaynak olmaz; backend/API yetki kontrolü zorunlu kalır.

---

## 9. Studio İçinde Yönetim Paneli

DBCreate ana frontend'ine yeni rota:

```text
/projects/:projectId/admin-panel
```

Bu sayfa şunları içerir:

- Admin panel aktif/pasif switch
- Slug ve URL kartı
- Tema/branding ayarları
- Resource listesi
- Resource görünürlük toggle
- Kolon label/input override ayarları
- Listede görünecek kolonlar
- Formda görünecek kolonlar
- Relation display field seçimi
- Preview link
- İleride ZIP codegen indirme kartı

ProjectDetail sol menüsüne yeni link:

```text
Admin Panel
```

---

## 10. SDK Genişlemesi

`@dbcreate/client` içine yeni namespace:

```ts
client.adminPanel.get(projectId)
client.adminPanel.update(projectId, input)
client.adminPanel.resources.list(projectId)
client.adminPanel.resources.update(projectId, resourceId, input)
client.adminPanel.fields.update(projectId, resourceId, fieldId, input)
client.adminPanel.previewUrl(projectId)
client.adminPanel.codegen.result(projectId)
client.adminPanel.codegen.downloadZip(projectId)
```

Tipler:

```ts
type AdminPanelProject = {
  id: string;
  projectId: string;
  enabled: boolean;
  slug: string;
  title: string;
  description: string | null;
  theme: AdminPanelTheme;
  resources: AdminResource[];
};

type AdminResource = {
  id: string;
  tableId: string;
  tableName: string;
  label: string;
  icon: string | null;
  visible: boolean;
  listConfig: AdminListConfig;
  formConfig: AdminFormConfig;
  fields: AdminFieldOverride[];
};
```

---

## 11. Güvenlik Modeli

Admin panel, normal CRUD panelinden daha hassas olur. Bu yüzden:

- Şifreli login zorunlu olmalı.
- Yetki kontrolü backend tarafında yapılmalı.
- UI sadece yetkiyi yansıtır, güvenlik kaynağı olmaz.
- API key localStorage'da tutulursa risk dokümante edilmeli.
- Admin runtime public açılırsa HTTPS zorunlu olmalı.
- Audit log her admin aksiyonunu kaydetmeli.
- Delete işlemleri confirm dialog ile yapılmalı.
- Bulk delete için ikinci onay gerekebilir.

Önerilen audit event'leri:

```text
admin.login
admin.resource.list
admin.row.create
admin.row.update
admin.row.delete
admin.bulk.delete
admin.export.csv
admin.config.update
```

---

## 12. Fazlara Bölünmüş İş Planı

### Faz 0: Dokümantasyon ve kararlar

- [x] Bu doküman oluşturuldu.
- [x] Runtime mı generator mı önce yapılacak kararı — **önce dinamik runtime, sonra code generator** (REST API Create ile aynı sıra).
- [x] Admin panelin Studio backend mi api-runtime mı üzerinden çalışacağı kararı — **Studio backend:** admin config, resource/override CRUD, manifest; **api-runtime:** tablo CRUD + JWT auth (`/p/:slug/...`).
- [x] İlk auth modeli kararı — **REST API Create kullanıcı/rol JWT'si**; admin-runtime login → api-runtime `auth/login`.

Öneri (uygulandı):

```text
Önce dinamik runtime + Studio backend data endpoint'leri.
Sonra code generator.
```

### Faz 1: Backend admin config

- [x] `009_admin_runtime.sql` migration.
- [x] `backend/src/modules/adminRuntime/` modülü.
- [x] Admin project config CRUD.
- [x] Resource auto-bootstrap: proje tablolarından default resource üret.
- [x] Field override CRUD.
- [x] Admin preview URL endpoint (`GET /api/admin-public/:slug/manifest`).
- [x] Backend testleri (`backend/tests/admin-runtime-management.test.ts`, 10 test).

Endpoint önerileri:

```text
GET    /api/projects/:projectId/admin-panel
PATCH  /api/projects/:projectId/admin-panel
POST   /api/projects/:projectId/admin-panel/bootstrap
GET    /api/projects/:projectId/admin-panel/resources
PATCH  /api/projects/:projectId/admin-panel/resources/:resourceId
PATCH  /api/projects/:projectId/admin-panel/resources/:resourceId/fields/:fieldId
```

### Faz 2: Admin Core

- [x] `packages/admin-core/` paketi.
- [x] Schema -> resources mapper (`buildResourceFields`).
- [x] Column type -> field mapper (`inferInputType`).
- [x] Relation -> select config mapper.
- [x] Permission -> action guard mapper (`canPerform`).
- [x] Unit testler (14/14 vitest).

### Faz 3: admin-runtime uygulaması

- [x] `admin-runtime/` React/Vite app.
- [x] `/a/:projectSlug/login`
- [x] `/a/:projectSlug` (dashboard)
- [x] Resource list page.
- [x] Create/edit form page.
- [x] Relation select/autocomplete (hedef tablodan ilk 200 satır + etiket kolonu).
- [~] Permission-aware buttons — yetki **api-runtime** tarafında; `admin-core` `canPerform` henüz admin-runtime UI'a bağlı değil.
- [x] Dashboard.
- [x] Build script + root scripts (`build:admin-runtime`, `dev:admin-runtime`).
- [ ] CI'a admin-runtime build/test ekleme.

### Faz 4: Studio yönetim ekranı

- [x] Frontend rota: `/projects/:projectId/admin-panel`
- [x] ProjectDetail sol menü linki.
- [x] Admin status card.
- [x] Resources table.
- [x] Field override editor.
- [x] Preview link (port 3200).
- [x] i18n TR/EN.
- [x] SDK namespace (`client.adminPanel`).

### Faz 5: Admin Panel Code Generator

- [x] `backend/src/modules/adminCodegen/`
- [x] React/Vite admin panel scaffold (27 dosya).
- [x] Generated SDK client (`studioClient` + `runtimeClient`).
- [x] Auth screen.
- [x] Resource pages generated from schema.
- [x] ZIP download endpoint (`GET .../admin-panel/codegen?format=zip`).
- [x] Quality gate: `backend/scripts/admin-codegen-quality-gate.ts` + `backend/tests/admin-codegen.test.ts` (6 test).

---

## 13. Öncelik ve Tahmini Süre

| Faz | İş | Tahmin | Durum |
| --- | -- | ------ | ----- |
| 0 | Doküman + kararlar | — | tamamlandı |
| 1 | Backend admin config | 1.5 gün | tamamlandı |
| 2 | admin-core | 1 gün | tamamlandı |
| 3 | admin-runtime MVP | 3-4 gün | tamamlandı (CI adımı hariç) |
| 4 | Studio yönetim ekranı | 2 gün | tamamlandı |
| 5 | Code generator | 3-4 gün | tamamlandı |

Toplam MVP:

```text
Yaklaşık 7-9 gün
```

Code generator dahil tam paket:

```text
Yaklaşık 11-13 gün
```

---

## 14. MVP Kapsamı

İlk sürümde olmalı:

- Admin panel enable/disable.
- Slug + title ayarı.
- Otomatik resource üretimi.
- Tablolar için list/create/edit/delete.
- Tip bazlı form inputları.
- Relation select.
- Basit dashboard.
- Studio içinden preview link.
- Yetkiye göre create/update/delete butonlarını gizleme — kısmen (API/JWT); UI buton gizleme henüz yok.
- Audit event — api-runtime audit (REST API Create ile paylaşımlı).
- Testler.

İlk sürümde olmayabilir:

- ~~Generated admin ZIP~~ (Faz 5 ile eklendi).
- Dashboard widget builder.
- Inline relation create.
- Advanced theme builder.
- Chart/report builder.
- Drag-drop form designer.

---

## 15. Uzun Vadeli Fikirler

- Drag-drop admin form designer.
- Tabloya özel custom action button.
- Workflow automation: "status değişince webhook çalıştır".
- Chart/report builder.
- Role-based menu builder.
- Multi-tenant admin panel.
- White-label admin panel export.
- Tauri desktop admin shell.
- Docker deploy template.

---

## 16. Net Öneri

Bu proje için en doğru sıra (uygulandı — 2026-05):

1. **Backend admin config + migration** — tamam
2. **admin-core** — tamam
3. **admin-runtime MVP** — tamam
4. **Studio içinden Admin Panel yönetim sayfası** — tamam
5. **Code generator** — tamam

Sonraki iyileştirmeler: CI'ya `admin-runtime` eklemek, `canPerform` ile UI buton gizleme.

REST API Create'de yaptığımız modele benzer ilerleyelim:

```text
Önce çalışan dinamik runtime.
Sonra kaynak kod üretici.
```

Böylece daha hızlı değer üretiriz, daha az risk alırız ve aynı mimariyi
ileride generated admin panel için tekrar kullanırız.
