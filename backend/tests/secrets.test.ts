import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret } from "../src/shared/secrets";

describe("secret encryption", () => {
  it("round-trips a password", () => {
    process.env.DATA_KEY = "test-data-key";
    const enc = encryptSecret("s3cret");
    expect(enc).toMatch(/^enc:v1:/);
    expect(decryptSecret(enc)).toBe("s3cret");
  });

  it("leaves legacy plaintext unchanged on decrypt", () => {
    expect(decryptSecret("plain-old")).toBe("plain-old");
  });

  it("is idempotent on already-encrypted values", () => {
    process.env.DATA_KEY = "test-data-key";
    const enc = encryptSecret("once");
    expect(encryptSecret(enc)).toBe(enc);
  });
});
