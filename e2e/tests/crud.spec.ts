import { test, expect } from "@playwright/test";
import { E2E_API_BASE, E2E_API_KEY } from "../constants";
import { registerUser, createProjectViaApi } from "../helpers";

function uniqueEmail(): string {
  return `e2e-crud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@test.com`;
}

const password = "test-pass-123";

test.describe("Project CRUD flow", () => {
  test("create project via UI dialog", async ({ page }) => {
    const email = uniqueEmail();
    await registerUser(page, email, password);

    // Set flags to prevent onboarding wizard
    await page.evaluate(() => {
      const auth = JSON.parse(localStorage.getItem("dbcreate.auth") ?? "{}");
      const uid = auth?.state?.user?.id ?? "anon";
      localStorage.setItem(`dbcreate.onboarded.${uid}`, "1");
      localStorage.setItem(`dbcreate.gettingStarted.dismissed.${uid}`, "1");
    });

    // Navigate to projects with new=1 to open create dialog directly
    await page.goto("/projects?new=1");
    await page.waitForSelector("#proj-name", { timeout: 10_000 });

    // Fill in project name and submit
    const projectName = `E2E Test Project ${Date.now()}`;
    await page.fill("#proj-name", projectName);
    await page.click('button[type="submit"]');

    // Verify the new project appears in the grid
    await expect(page.locator(`text=${projectName}`).first()).toBeVisible({
      timeout: 10_000,
    });
  });

  test("navigate into project and see empty table list", async ({ page }) => {
    const email = uniqueEmail();
    await registerUser(page, email, password);
    const projectId = await createProjectViaApi(page, "CRUD Nav Test");

    await page.goto(`/projects/${projectId}`);
    await page.waitForURL(`/projects/${projectId}`, { timeout: 5_000 });

    // Should see project detail page with Tables heading
    await expect(page.locator("text=Tables").first()).toBeVisible({
      timeout: 10_000,
    });
  });

  test("create table, add rows, verify via API", async ({ page }) => {
    const email = uniqueEmail();
    await registerUser(page, email, password);
    const projectId = await createProjectViaApi(page, "API CRUD Test");

    // Get token from browser localStorage
    const token = await page.evaluate(() => {
      const raw = localStorage.getItem("dbcreate.auth");
      return raw ? JSON.parse(raw).state?.token : null;
    });
    expect(token).toBeTruthy();

    const headers = {
      "x-api-key": E2E_API_KEY,
      "content-type": "application/json",
      authorization: `Bearer ${token}`,
    };

    // Create a table via API
    const tableRes = await page.request.post(
      `${E2E_API_BASE}/api/projects/${projectId}/tables`,
      { headers, data: { name: "contacts" } },
    );
    const tableBody = await tableRes.json();
    expect(tableBody.ok).toBe(true);
    const tableId = tableBody.data.id;

    // Add columns via API (use correct column types from backend schema: string, int, bool, etc.)
    for (const [colName, colType] of [["name", "string"], ["email", "string"], ["age", "int"]] as const) {
      const colRes = await page.request.post(
        `${E2E_API_BASE}/api/projects/${projectId}/tables/${tableId}/columns`,
        { headers, data: { name: colName, type: colType } },
      );
      expect(colRes.ok()).toBe(true);
    }

    // Create a row via API
    const rowRes = await page.request.post(
      `${E2E_API_BASE}/api/projects/${projectId}/tables/${tableId}/rows`,
      { headers, data: { data: { name: "Alice", email: "alice@test.com", age: 30 } } },
    );
    const rowBody = await rowRes.json();
    expect(rowBody.ok).toBe(true);

    // List rows via API
    const listRes = await page.request.get(
      `${E2E_API_BASE}/api/projects/${projectId}/tables/${tableId}/rows?limit=50`,
      { headers },
    );
    const listBody = await listRes.json();
    expect(listBody.ok).toBe(true);
    expect(listBody.data.length).toBeGreaterThanOrEqual(1);

    // Navigate to rows page in UI (route is /projects/:projectId/tables/:tableId/rows)
    await page.goto(`/projects/${projectId}/tables/${tableId}/rows`);
    // Wait for the page to render - check for DBCreate brand in sidebar
    await page.waitForSelector("text=DBCreate", { timeout: 10_000 });
    // Check for the table name in the page heading
    const tableHeading = page.locator("h2:has-text('contacts')");
    await expect(tableHeading).toBeVisible({ timeout: 10_000 });
    // Verify row data is visible
    await expect(page.locator("text=Alice").first()).toBeVisible({
      timeout: 5_000,
    });
    await expect(page.locator("text=alice@test.com").first()).toBeVisible({
      timeout: 5_000,
    });
  });
});
