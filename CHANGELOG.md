# Changelog

## 0.9.0 — 2026-08-30

Self-host ürünleşme.

### Kurulum
- `.env.example` (kök, backend, api-runtime, admin-runtime)
- `npm run dev` 6 süreç (`admin` prefix)
- `npm run start:all`, `start:admin`, `start:web`, `backup`
- PM2 `ecosystem.config.cjs`, Docker Compose + Dockerfile
- Self-host kılavuzu: admin-runtime, tek writer, yedek script

### Güvenlik
- CORS allowlist (`CORS_ORIGIN`)
- `/metrics` token veya production loopback
- `/health` `SELECT 1`
- Harici bağlantı parolaları AES-256-GCM (`DATA_KEY`)
- `PLUGIN_ENABLED`, UI sandbox uyarısı
- Plugin `afterRead` migration 018 CHECK

### Güvenilirlik
- `scripts/backup-sqlite.mjs` / `.sh`
- Production migration checksum fail

### Kalite
- CI: admin-core test, admin-runtime + cli build
- Kullanılmayan `sequelize` / `morgan` (canlı sunucu; codegen şablonu morgan kullanmaya devam eder)

### Sürüm
- Kök sürüm 0.9.0 (1.0.0 iddiası geri alındı)
- LICENSE, bu changelog, docs/RELEASE.md
