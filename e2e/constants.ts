/** Dedicated backend port for Playwright — avoids clashing with `npm run dev:backend` on 3000. */
export const E2E_API_PORT = 3099;
export const E2E_API_BASE = `http://127.0.0.1:${E2E_API_PORT}`;
export const E2E_API_KEY = "test-e2e-key";
