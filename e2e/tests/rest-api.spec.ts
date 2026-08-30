import { test, expect } from "@playwright/test";
import { E2E_API_BASE, E2E_API_KEY } from "../constants";
import { registerUser, createProjectViaApi } from "../helpers";

function uniqueEmail(): string {
  return `e2e-rest-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@test.com`;
}

test.describe("REST API enable", () => {
  test("enable public REST API for a project", async ({ page }) => {
    await registerUser(page, uniqueEmail(), "test-pass-123");
    const projectId = await createProjectViaApi(page, "REST Enable Test");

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

    const created = await page.request.get(
      `${E2E_API_BASE}/api/projects/${projectId}/rest-api`,
      { headers },
    );
    expect(created.ok()).toBe(true);
    const createdBody = await created.json();
    expect(createdBody.ok).toBe(true);
    expect(createdBody.data.enabled).toBe(false);

    const patched = await page.request.patch(
      `${E2E_API_BASE}/api/projects/${projectId}/rest-api`,
      { headers, data: { enabled: true } },
    );
    expect(patched.ok()).toBe(true);
    const patchedBody = await patched.json();
    expect(patchedBody.ok).toBe(true);
    expect(patchedBody.data.enabled).toBe(true);
    expect(patchedBody.data.jwtSecret).toBeUndefined();
    expect(patchedBody.data.jwt_secret).toBeUndefined();
  });
});
