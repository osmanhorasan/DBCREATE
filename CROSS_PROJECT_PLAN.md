# Cross-Project Feature Distribution Plan

## 1. İş Akışı

Her adımda: implementasyon → test → lint → typecheck → sonraki adım

```
Phase 1 — Altyapı (api-runtime + sdk)
├── ✅ 1.1 api-runtime: Standart Hata Kodları
├── ✅ 1.2 @dbcreate/client: ErrorCode type + Version header
└── ✅ 1.3 api-runtime: API Versiyonlama + Metrics

Phase 2 — Frontend UI
├── ✅ 2.1 OAuth Login UI
├── ✅ 2.2 Error Code handling
├── ✅ 2.3 Webhook Management UI
├── ✅ 2.4 Validation Rule UI
├── ✅ 2.5 Views UI
└── ✅ 2.6 External Connections UI

Phase 3 — SDK Clients
├── ✅ 3.1 clients/python: Error models + version header
├── ✅ 3.2 clients/go: Error models + version header
└── ✅ 3.3 clients/java: Error models + version header

Phase 4 — Admin Runtime
└── ✅ 4.1 OAuth Login
```

## 2. Detaylı Görevler

### Phase 1.1 — api-runtime: Standart Hata Kodları
- `src/errors.ts` (yeni): `ErrorCode` constant'ları, `ApiError` class'ı, `statusCodeToErrorCode` helper
- `src/response.ts`: `fail()` helper'ı (code + details desteği), `ok()` helper'ı
- `src/app.ts`: Global error handler'da `error.code` ekle (ApiError, ZodError, unhandled)
- Tüm route'lardaki `res.status(XXX).json(...)` çağrılarına error code ekle

### Phase 1.2 — @dbcreate/client: ErrorCode type + Version header
- `src/client.ts`: `ApiClientError`'a `code?: string` field'ı
- `src/types.ts`: `ApiErrorResponse` tipine `code: string`
- `src/client.ts`: `X-API-Version` header desteği (opsiyonel `apiVersion` parametresi)

### Phase 1.3 — api-runtime: API Versiyonlama + Metrics
- `src/middleware.ts`: `versionMiddleware` — `req.apiVersion`, Accept-Version header
- `src/metrics.ts` (yeni): `prom-client` ile request duration/query counter/active connections
- `src/app.ts`: `GET /metrics` endpoint, metrics middleware mount

### Phase 2.1 — frontend: OAuth Login UI
- Mevcut `LoginPage.tsx`'e "Google/GitHub ile giriş" butonları
- `/api/oauth`'tan provider listesini fetch et
- Provider butonları → `window.location.href = /api/oauth/:provider`
- Callback sonrası token'ı URL'den al → store'a kaydet

### Phase 2.2 — frontend: Error Code handling
- API client'da gelen `error.code` değerine göre toast mesajı
- i18n sözlüğüne hata kodu mesajları (TR/EN)

### Phase 2.3 — frontend: Webhook Management UI
- `src/components/WebhookCard.tsx`: Webhook listesi
- `src/components/WebhookForm.tsx`: Oluşturma/düzenleme (name, url, events, secret)
- `src/components/WebhookLogs.tsx`: Log görüntüleme

### Phase 2.4 — frontend: Validation Rule UI
- Kolon düzenleme modal'ına "Validation Rules" sekmesi
- Kural ekleme (ruleType enum dropdown + ruleValue input)
- Kural listesi + silme

### Phase 2.5 — frontend: Views UI
- View listesi sayfası (proje detayında)
- View oluşturma/düzenleme (filter + sort JSON editor)
- View çalıştırma (sonuçları tablo olarak göster)

### Phase 2.6 — frontend: External Connections UI
- Harici bağlantı CRUD form (dbType, host, port, database, username, password)
- Test bağlantı butonu
- Tablo listesi + import onay dialog

### Phase 3 — SDK Clients
- Her SDK'da `ErrorCode` string enum/constants
- Her SDK'da `ApiError` model/class'ına `code: string`
- Her SDK'da client constructor'a `apiVersion?: string`
- Tüm isteklerde `X-API-Version` header

### Phase 4 — admin-runtime: OAuth Login
- `LoginPage.tsx`'e OAuth provider butonları
- Callback URL yönetimi, token extraction
