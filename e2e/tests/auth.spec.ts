import { test, expect } from "@playwright/test";
import { E2E_API_BASE, E2E_API_KEY } from "../constants";
import { registerUser, createProjectViaApi } from "../helpers";

test.describe("Auth flow", () => {
  test("register a new user via UI and land on projects page", async ({
    page,
  }) => {
    const email = `e2e-${Date.now()}@test.com`;
    const password = "test-pass-123";

    // Set correct settings and English locale before navigating
    await page.goto("/");
    await page.evaluate(
      ({ baseUrl, apiKey }) => {
      localStorage.setItem(
        "dbcreate.settings",
        JSON.stringify({
          state: {
            baseUrl,
            apiKey,
          },
          version: 0,
        }),
      );
      localStorage.setItem(
        "dbcreate.locale",
        JSON.stringify({ state: { locale: "en" }, version: 0 }),
      );
    },
      { baseUrl: E2E_API_BASE, apiKey: E2E_API_KEY },
    );

    await page.goto("/register");
    await page.waitForSelector('input[name="email"]', { timeout: 5_000 });
    await page.fill('input[name="email"]', email);
    await page.fill('input[name="password"]', password);
    await page.click('button[type="submit"]');

    await page.waitForURL("/projects", { timeout: 15_000 });
  });

  test("login with existing credentials", async ({ page }) => {
    const email = `e2e-login-${Date.now()}@test.com`;
    const password = "test-pass-123";
    await registerUser(page, email, password);

    // Create a project so onboarding wizard doesn't block sidebar
    await createProjectViaApi(page, "Logout Test Project");

    // Logout via sidebar button (locale is English from registerUser helper)
    await page.goto("/projects");
    await page.waitForSelector("text=DBCreate", { timeout: 10_000 });
    await page.click('button:has-text("Sign out")');
    await page.waitForURL("/login", { timeout: 5_000 });

    // Login again via UI
    await page.waitForSelector('input[name="email"]', { timeout: 5_000 });
    await page.fill('input[name="email"]', email);
    await page.fill('input[name="password"]', password);
    await page.click('button[type="submit"]');

    await page.waitForURL("/projects", { timeout: 15_000 });
  });

  test("wrong credentials show error", async ({ page }) => {
    await page.goto("/login");
    await page.waitForSelector('input[name="email"]', { timeout: 5_000 });
    await page.fill('input[name="email"]', "wrong@test.com");
    await page.fill('input[name="password"]', "wrong-pass");
    await page.click('button[type="submit"]');

    // Should stay on login page
    await expect(page.locator('input[name="email"]')).toBeVisible({
      timeout: 5_000,
    });
    // Error message should appear (inline error div)
    const errorDiv = page.locator(
      "div.border-destructive",
    );
    await expect(errorDiv.first()).toBeVisible({ timeout: 5_000 });
  });

  test("unauthenticated user can access public pages", async ({ page }) => {
    // App has no ProtectedRoute — pages render without redirect
    await page.goto("/projects");
    await page.waitForSelector("text=DBCreate", { timeout: 10_000 });
    // Should see anonymous user in sidebar
    await expect(
      page.locator("text=Anonymous").or(page.locator("text=Anonim")).first(),
    ).toBeVisible({ timeout: 5_000 });
  });
});
