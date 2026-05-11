import { describe, expect, it } from "vitest";
import { useSettings } from "./settings";

describe("settings store", () => {
  it("has sensible defaults", () => {
    const state = useSettings.getState();
    expect(state.baseUrl).toMatch(/^https?:\/\//);
    expect(state.apiKey.length).toBeGreaterThan(0);
  });

  it("setBaseUrl updates the value", () => {
    useSettings.getState().setBaseUrl("http://example.com:1234");
    expect(useSettings.getState().baseUrl).toBe("http://example.com:1234");
  });

  it("setApiKey updates the value", () => {
    useSettings.getState().setApiKey("my-key");
    expect(useSettings.getState().apiKey).toBe("my-key");
  });
});
