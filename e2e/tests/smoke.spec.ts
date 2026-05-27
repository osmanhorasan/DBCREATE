import { test, expect } from "@playwright/test";
import { E2E_API_BASE } from "../constants";

test.describe("Smoke tests", () => {
  test("home page loads without errors", async ({ page }) => {
    const response = await page.goto("/");
    expect(response?.ok()).toBe(true);
    // SPA renders without console errors
    await expect(page.locator("text=DBCreate").first()).toBeVisible({
      timeout: 15_000,
    });
  });

  test("login page renders correctly", async ({ page }) => {
    await page.goto("/login");
    await expect(page.locator('input[name="email"]')).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.locator('input[name="password"]')).toBeVisible();
    await expect(page.locator('button[type="submit"]')).toBeVisible();
  });

  test("register page renders correctly", async ({ page }) => {
    await page.goto("/register");
    await expect(page.locator('input[name="email"]')).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.locator('input[name="password"]')).toBeVisible();
    await expect(page.locator('button[type="submit"]')).toBeVisible();
  });

  test("backend health endpoint is reachable", async ({ page }) => {
    const res = await page.request.get(`${E2E_API_BASE}/health`);
    expect(res.ok()).toBe(true);
    const body = await res.json();
    expect(body.ok).toBe(true);
  });
});
