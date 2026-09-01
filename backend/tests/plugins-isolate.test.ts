import { afterEach, describe, expect, it, vi } from "vitest";
import { executePlugin } from "../src/modules/plugins/plugins.service";

describe("plugin worker isolate", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns transformed data from the worker", async () => {
    const result = await executePlugin(
      "ctx.data.title = String(ctx.data.title || '') + '!'; return ctx.data;",
      { data: { title: "hi" }, tableId: "t1" },
    );
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data).toEqual({ title: "hi!" });
  });

  it("rejects require/process patterns before the worker starts", async () => {
    const result = await executePlugin("return require('fs')", { data: {} });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/forbidden/i);
  });

  it("times out a tight loop", async () => {
    const result = await executePlugin("while (true) {}", { data: {} });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/timed out|timed out|Script execution timed out/i);
  }, 15_000);

  it("serializes ctx (drops functions)", async () => {
    const result = await executePlugin(
      "return { hasFn: typeof ctx.data.fn, title: ctx.data.title };",
      { data: { title: "x", fn: () => 1 } as Record<string, unknown> },
    );
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data).toEqual({ hasFn: "undefined", title: "x" });
  });
});
