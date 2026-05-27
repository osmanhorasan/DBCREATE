import { Page } from "@playwright/test";
import { E2E_API_BASE, E2E_API_KEY } from "./constants";

export async function registerUser(
  page: Page,
  email: string,
  password: string,
) {
  const res = await page.request.post(`${E2E_API_BASE}/api/auth/register`, {
    headers: { "x-api-key": E2E_API_KEY, "content-type": "application/json" },
    data: { email, password },
  });
  const body = await res.json();
  if (!body.ok) throw new Error(`Register failed: ${JSON.stringify(body)}`);
  const { token, user } = body.data;

  // Set localStorage so the frontend is authenticated
  await page.goto("/");
  await page.evaluate(
    ({ baseUrl, apiKey, token, user }) => {
      localStorage.setItem(
        "dbcreate.settings",
        JSON.stringify({
          state: { baseUrl, apiKey },
          version: 0,
        }),
      );
      localStorage.setItem(
        "dbcreate.locale",
        JSON.stringify({ state: { locale: "en" }, version: 0 }),
      );
      localStorage.setItem(
        "dbcreate.auth",
        JSON.stringify({
          state: {
            token,
            user,
            expiresAt: new Date(Date.now() + 86400_000).toISOString(),
          },
          version: 0,
        }),
      );
    },
    { baseUrl: E2E_API_BASE, apiKey: E2E_API_KEY, token, user },
  );

  return { apiKey: E2E_API_KEY, baseUrl: E2E_API_BASE, token, user };
}

export async function createProjectViaApi(
  page: Page,
  name: string,
): Promise<string> {
  const token = await page.evaluate(() => {
    const raw = localStorage.getItem("dbcreate.auth");
    if (!raw) return null;
    return JSON.parse(raw).state?.token ?? null;
  });

  const res = await page.request.post(`${E2E_API_BASE}/api/projects`, {
    headers: {
      "x-api-key": E2E_API_KEY,
      "content-type": "application/json",
      authorization: `Bearer ${token}`,
    },
    data: { name },
  });
  const body = await res.json();
  if (!body.ok) throw new Error(`Create project failed: ${JSON.stringify(body)}`);
  return body.data.id;
}
