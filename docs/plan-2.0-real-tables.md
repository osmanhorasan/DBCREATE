---
name: DBCreate 2.0 gerçek tablolar
overview: "Publish anında gerçek SQL tabloları oluştur; api-runtime JSON satır deposundan çıksın. Studio şema kaynağı kalır. Bu plan 1.x’te uygulanmaz."
todos:
  - id: publish-ddl
    content: "Publish: proje şemasından CREATE TABLE (SQLite, sonra isteğe bağlı Postgres) + rows_meta → satır kopyası"
    status: pending
  - id: runtime-sql
    content: "api-runtime CRUD’u rows_meta.data_json yerine gerçek tablolara bağla; filtre/sıralama SQL"
    status: pending
  - id: dual-write-cutover
    content: "Kesme: Studio şema kaynağı; yayınlanmış veri SQL. Geri alma ve boş proje yolları"
    status: pending
  - id: doctor-wizard
    content: "İsteğe bağlı: dbcreate doctor + kurulum sihirbazı (API_KEY/DATA_KEY, port)"
    status: pending
isProject: false
---

# DBCreate 2.0 — gerçek tablolar

**Bu doküman bir uygulama planıdır; 1.0 / 1.x koduna dokunulmaz.** Ayrı PR serisi, ayrı semver tavanı.

## Ürün tezi (sabit)

Tarayıcıdan şema + satır yönet, snapshot al, REST ve admin paneli yayınla veya ZIP indir. Hedef: lokal / self-host geliştirici ve küçük ekip.

**NocoDB / Airtable kopyası değil:** kanban, takvim, AI, yorum, form builder yok.

**Tauri yok.** Self-host tarayıcı ürünü.

2.0’ın asıl özelliği yüzey değil: **yayın motoru ile Studio verisini aynı SQL dünyasına çekmek.**

## Bugünkü tavan (dürüst)

| Katman | Gerçek |
|--------|--------|
| Studio satırları | SQLite `rows_meta.data_json` (JSON blob) |
| Filtre / sıralama | JS bellek-içi (Studio) |
| `api-runtime` (:3100) | Aynı `rows_meta` JSON |
| Codegen ZIP | Ayrı SQLite + gerçek `CREATE TABLE` |

Studio içi veri ile üretilen proje **aynı motor değil**. 1.0 bunu CHANGELOG’da açık tutar; 2.0 bu yalanı kapatır.

## Hedef durum

1. Proje **publish** edilince (REST aç / yayın) hedef DB’de gerçek `CREATE TABLE` + indeks/FK (desteklenen alt küme).
2. Mevcut `rows_meta` satırları tablo satırlarına **kopyalanır** (tek seferlik veya yeniden-yayın).
3. `api-runtime` JSON yerine **SQL** okur/yazar. OpenAPI ve izinler aynı kalır.
4. Studio **şema kaynağı** kalır: kolon ekle/sil Studio’da; publish şema farkını uygular (migration).
5. Codegen ZIP ve canlı runtime **aynı tablo modeli**ni paylaşır.

İsteğe bağlı sonraki dilimler (çekirdek SQL olmadan yok):

- `dbcreate doctor` + kurulum sihirbazı (`API_KEY` / `DATA_KEY`, port çakışması).
- Studio backend için isteğe bağlı Postgres (SQLite default kalır).
- Client SDK hizası (Python `@dbcreate/client` ile veya “deneysel”).
- Plugin worker isolate — yalnızca gerçek tablolar + `PLUGIN_ENABLED` sonrası.

## Bilinçli olarak eklenmeyecek

Kanban, takvim, AI, global proje ağacı, SaaS faturalama, spreadsheet klavyesi, plugin marketplace, Tauri, çok kiracılı SaaS, form builder, yorum.

## Tasarım kararları (2.0 başlamadan kilitlenecek)

1. **Tek writer:** Compose / self-host’ta SQLite tek yazar. Postgres seçilirse connection string + tek runtime süreci varsayılanı.
2. **Kesme modeli:** Publish öncesi Studio JSON; publish sonrası runtime SQL. Studio Rows ya (a) SQL’i okur ya da (b) şema-only kalır ve satır UI runtime/admin’e yönlenir. Karar: **Studio Rows, yayınlanmış projede SQL’i okusun** — aksi halde iki kaynak tekrar doğar.
3. **Tip eşlemesi:** mevcut canonical tipler (`string`, `int`, `bool`, `json`, …) → SQLite / Postgres DDL. JSON kolonlar SQL `TEXT` + uygulama doğrulaması olarak kalabilir (v1).
4. **Kimlik:** `rows_meta.id` UUID’si gerçek tabloda birincil anahtar veya ayrı `_id` kolonu. Tercih: **UUID PK**, mevcut REST `:id` kırılmaz.
5. **İlişkiler:** Studio `relations` → SQL FK. Döngü / desteklenmeyen aksiyonlar publish’te uyarı + atlama (sessiz kayıp yok).
6. **Geri alma:** “unpublish” tabloları silmez; runtime JSON’a dönmez. Yeni publish şema diff uygular. Felaket: backup JSON (1.x CLI `backup export`) hâlâ şema+JSON; 2.0 backup’a SQL dump eklenir.

## Çalışma sırası (PR dilimleri)

Her dilim: implement → test → lint → typecheck. Gerçek SQL olmadan yeni Studio sayfası yok.

| Sıra | Dilim | Çıktı |
|------|--------|--------|
| 1 | DDL üretici | Şemadan SQLite `CREATE TABLE` + indeks; birim test |
| 2 | Satır kopyası | `rows_meta` → INSERT; tip coerce hataları görünür |
| 3 | Publish API | `POST .../publish` veya REST enable yolu DDL+kopya çalıştırır; durum alanı (`unpublished` / `published`) |
| 4 | api-runtime SQL | list/read/create/update/delete SQL; JSON yolu kapanır |
| 5 | Studio Rows SQL | Yayınlanmış projede Rows gerçek tabloyu okur |
| 6 | Şema diff publish | Kolon ekle/sil ALTER (SQLite recreate uyarısı dürüst) |
| 7 | Filtre/sıralama SQL | JS tarayıcısı kalkar; limit tavanı belgelenir |
| 8 | Backup/codegen hizası | ZIP ve canlı runtime aynı DDL |
| 9+ | doctor, isteğe bağlı Postgres, plugin isolate | Çekirdek yeşil olmadan yok |

## Doğrulama (2.0 kapısı)

- Backend: publish → `PRAGMA table_info` / `\d` gerçek kolonlar; runtime GET/POST SQL.
- E2E: proje → tablo → N satır → REST enable → `:3100` satır JSON store’da değil tabloda.
- Dürüstlük: README / CHANGELOG “JSON tavanı kalktı”; milyon satır hâlâ ayrı kapasite iddiası değil (indeks + SQL, ama SaaS ölçeği yok).
- Regresyon: unpublished proje hâlâ JSON (veya 2.0’da unpublished yasak — karar dilim 3’te).

## Riskler

- SQLite `ALTER` zayıf; kolon tipi değişimi recreate ister — UI’da onay + veri kaybı uyarısı.
- Çift kaynak (Studio JSON + SQL) bir gece bile yaşarsa kullanıcıya yalan söylenir — kesme tek PR’da kapanmalı.
- `json` kolonlar ve serbest şema plugin’leri SQL’de daralır; plugin isolate 2.0 sonu.

## 1.x ile ilişki

1.x CLI `backup` / `codegen zip` / `rest enable` 2.0’da aynı komutları kullanır; publish motoru değişir, komut yüzeyi değil.
