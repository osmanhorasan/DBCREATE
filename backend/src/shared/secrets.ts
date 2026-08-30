import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const PREFIX = "enc:v1:";

const keyBuffer = (): Buffer => {
  const secret = process.env.DATA_KEY || process.env.API_KEY || "dbcreate-dev-data-key";
  return createHash("sha256").update(secret).digest();
};

export const encryptSecret = (plain: string | null | undefined): string | null => {
  if (plain === null || plain === undefined) return null;
  if (plain === "") return "";
  if (plain.startsWith(PREFIX)) return plain;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyBuffer(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString("base64url")}:${tag.toString("base64url")}:${enc.toString("base64url")}`;
};

export const decryptSecret = (stored: string | null | undefined): string | null => {
  if (stored === null || stored === undefined || stored === "") return stored ?? null;
  if (!stored.startsWith(PREFIX)) return stored;
  const parts = stored.slice(PREFIX.length).split(":");
  if (parts.length !== 3) return stored;
  const [ivB64, tagB64, dataB64] = parts as [string, string, string];
  try {
    const decipher = createDecipheriv("aes-256-gcm", keyBuffer(), Buffer.from(ivB64, "base64url"));
    decipher.setAuthTag(Buffer.from(tagB64, "base64url"));
    const out = Buffer.concat([
      decipher.update(Buffer.from(dataB64, "base64url")),
      decipher.final(),
    ]);
    return out.toString("utf8");
  } catch {
    return stored;
  }
};
