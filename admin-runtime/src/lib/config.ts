/**
 * Admin runtime calistirilirken iki backend'e erisir:
 *  - Studio (DBCreate yonetim API'si): manifest (resources + columns + relations) cekmek icin.
 *      Public endpoint kullanir: /api/admin-public/:slug/manifest.
 *  - API runtime (REST API Create): login + CRUD icin. Public: /p/:slug/...
 *
 * Vite env'leri ile override edilebilir:
 *  - VITE_STUDIO_BASE_URL (default: http://127.0.0.1:3000)
 *  - VITE_RUNTIME_BASE_URL (default: http://127.0.0.1:3100)
 *  - VITE_ADMIN_PANEL_SLUG (eger uygulama tek panel'e fix edilecekse;
 *      bos ise URL'den /a/:slug okunur)
 */

const env = (import.meta as unknown as { env: Record<string, string | undefined> })
  .env;

export const STUDIO_BASE_URL =
  env.VITE_STUDIO_BASE_URL ?? "http://127.0.0.1:3000";

export const RUNTIME_BASE_URL =
  env.VITE_RUNTIME_BASE_URL ?? "http://127.0.0.1:3100";

export const FIXED_PANEL_SLUG: string | null =
  env.VITE_ADMIN_PANEL_SLUG ?? null;
