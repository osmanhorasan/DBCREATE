---
name: DBCreate 2.0 gerçek tablolar
overview: "Publish anında gerçek SQL tabloları. SQLite çekirdek 0.9.1’de geldi. Kalan: isteğe bağlı Postgres runtime ve plugin worker isolate."
todos:
  - id: publish-ddl
    content: "Publish: proje şemasından CREATE TABLE (SQLite) + rows_meta → satır kopyası"
    status: completed
  - id: runtime-sql
    content: "api-runtime CRUD’u yayınlanmış projede gerçek tablolara bağla; filtre/sıralama SQL"
    status: completed
  - id: dual-write-cutover
    content: "Kesme: Studio şema kaynağı; yayınlanmış veri SQL. Unpublish tabloları silmez."
    status: completed
  - id: doctor-wizard
    content: "dbcreate doctor + --init (API_KEY/DATA_KEY, port)"
    status: completed
  - id: optional-postgres
    content: "İsteğe bağlı DATABASE_URL Postgres runtime (SQLite default kalır)"
    status: completed
  - id: plugin-isolate
    content: "Plugin worker isolate — gerçek tablolar + PLUGIN_ENABLED sonrası"
    status: completed
isProject: false
---

# DBCreate 2.0 — gerçek tablolar

SQLite çekirdek **0.9.1’de uygulandı**. Bu belge tarihçe + kalan isteğe bağlı dilimler. Semver tavanı 0.9.x (1.0 Postgres/SaaS iddiası yok).

## Ürün tezi (sabit)

Tarayıcıdan şema + satır yönet, snapshot al, REST ve admin paneli yayınla veya ZIP indir. Hedef: lokal / self-host geliştirici ve küçük ekip.

**NocoDB / Airtable kopyası değil:** kanban, takvim, AI, yorum, form builder yok.

**Tauri yok.** Self-host tarayıcı ürünü.

2.0’ın asıl özelliği yüzey değil: **yayın motoru ile Studio verisini aynı SQL dünyasına çekmek.**

## Bugünkü tavan (0.9.1)

| Katman | Gerçek |
|--------|--------|
| Unpublished satırlar | SQLite `rows_meta.data_json` |
| Yayınlanmış satırlar | `pub_{slug}__{tablo}` fiziksel tablolar |
| Studio Rows (published) | SQL |
| `api-runtime` (published) | SQL |
| Codegen ZIP | Aynı kolon DDL (önek yok) |

## Hedef durum (çekirdek — yapıldı)

1. Proje **publish** edilince (REST aç) SQLite’ta gerçek `CREATE TABLE` + indeks/FK (desteklenen alt küme).
2. Mevcut `rows_meta` satırları tablo satırlarına kopyalanır.
3. `api-runtime` yayınlanmış projede **SQL** okur/yazar.
4. Studio **şema kaynağı** kalır; re-publish `ALTER ADD COLUMN`; tip değişimi recreate uyarısı.
5. Codegen ZIP ve canlı runtime aynı kolon modelini paylaşır.

## Kalan isteğe bağlı dilimler

- Studio backend için isteğe bağlı Postgres (`DATABASE_URL`; SQLite default).
- Plugin worker isolate — `PLUGIN_ENABLED` korunur.

## Bilinçli olarak eklenmeyecek

Kanban, takvim, AI, global proje ağacı, SaaS faturalama, spreadsheet klavyesi, plugin marketplace, Tauri, çok kiracılı SaaS, form builder, yorum.

## Tasarım kararları (kilitli)

1. **Tek writer:** self-host’ta SQLite tek yazar. Postgres seçilirse connection string + tek runtime süreci.
2. **Kesme:** Publish öncesi Studio JSON; publish sonrası runtime SQL. Studio Rows yayınlanmış projede SQL okur.
3. **Tip eşlemesi:** canonical tipler → SQLite / (ileride) Postgres DDL.
4. **Kimlik:** UUID PK; REST `:id` kırılmaz.
5. **İlişkiler:** Studio `relations` → SQL FK; döngüde uyarı + atlama.
6. **Geri alma:** unpublish tabloları silmez; runtime JSON’a dönmez.

## Çalışma sırası

| Sıra | Dilim | Durum |
|------|--------|--------|
| 1–8 | SQLite DDL, kopya, publish, runtime, Rows, ALTER, filtre, backup/codegen | 0.9.1 |
| doctor | `npm run doctor -- --init` | 0.9.1 Unreleased |
| 9+ | isteğe bağlı Postgres, plugin isolate | yapıldı (0.9.x, 1.0 iddiası yok) |

## Doğrulama (çekirdek kapısı — geçildi)

- Publish → `PRAGMA table_info` gerçek kolonlar; runtime GET/POST SQL.
- Unpublished proje hâlâ JSON.
- README / CHANGELOG JSON tavanını yayınlanmış yol için kapattı; milyon satır iddiası yok.
