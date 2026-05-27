import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";
import { createApp } from "../src/app";

let app: Awaited<ReturnType<typeof createApp>>;

beforeAll(async () => {
  app = await createApp();
});

describe("GET /api/oauth", () => {
  it("returns enabled providers (empty when no env vars set)", async () => {
    const res = await request(app).get("/api/oauth");
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(Array.isArray(res.body.data.providers)).toBe(true);
  });
});

describe("GET /api/oauth/google", () => {
  it("returns 400 for unsupported provider", async () => {
    const res = await request(app).get("/api/oauth/unsupported");
    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
    expect(res.body.error).toBe("Desteklenmeyen OAuth saglayici.");
  });
});

describe("GET /api/oauth/google/callback", () => {
  it("returns 500 when provider not configured (no env vars)", async () => {
    const res = await request(app).get("/api/oauth/google/callback");
    expect(res.status).toBe(500);
  });

  it("returns 400 for unsupported provider callback", async () => {
    const res = await request(app).get("/api/oauth/unsupported/callback");
    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
  });
});
