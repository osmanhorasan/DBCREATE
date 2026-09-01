import path from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { E2E_API_KEY, E2E_API_PORT } from "./constants";

/** `npm run test:e2e` runs from the repo root; webServer.cwd must be absolute. */
const rootDir = process.cwd();

export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: process.env.CI ? "github" : "html",
  timeout: 45_000,
  expect: { timeout: 15_000 },

  use: {
    baseURL: "http://127.0.0.1:5173",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },

  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],

  webServer: [
    {
      command: process.env.CI
        ? "node dist/server.js"
        : "npm run dev:backend",
      port: E2E_API_PORT,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      stdout: "pipe",
      stderr: "pipe",
      env: {
        PORT: String(E2E_API_PORT),
        HOST: "127.0.0.1",
        API_KEY: E2E_API_KEY,
        SQLITE_PATH: "./data/e2e.db",
        LOG_LEVEL: "error",
      },
      cwd: process.env.CI ? path.join(rootDir, "backend") : rootDir,
    },
    {
      command: "node e2e/serve-static.mjs",
      port: 5173,
      reuseExistingServer: !process.env.CI,
      timeout: 15_000,
      stdout: "pipe",
      stderr: "pipe",
      cwd: rootDir,
    },
  ],
});
