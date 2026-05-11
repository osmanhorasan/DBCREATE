import { createHmac, timingSafeEqual } from "node:crypto";

const base64url = (input: Buffer | string) => {
  const buffer = typeof input === "string" ? Buffer.from(input) : input;
  return buffer
    .toString("base64")
    .replace(/=+$/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
};

const base64urlDecode = (input: string): Buffer => {
  const pad = input.length % 4 === 0 ? "" : "=".repeat(4 - (input.length % 4));
  const b64 = input.replace(/-/g, "+").replace(/_/g, "/") + pad;
  return Buffer.from(b64, "base64");
};

export type JwtClaims = {
  sub: string;
  kind: "user" | "client";
  aud: string;
  iat: number;
  exp: number;
  typ?: "access" | "refresh";
};

export const signJwt = (
  claims: Omit<JwtClaims, "iat" | "exp"> & { iat?: number; exp?: number },
  secret: string,
  expiresInSeconds: number,
): string => {
  const header = { alg: "HS256", typ: "JWT" };
  const now = Math.floor(Date.now() / 1000);
  const payload: JwtClaims = {
    sub: claims.sub,
    kind: claims.kind,
    aud: claims.aud,
    iat: now,
    exp: now + expiresInSeconds,
    typ: claims.typ ?? "access",
  };
  const head = base64url(JSON.stringify(header));
  const body = base64url(JSON.stringify(payload));
  const data = `${head}.${body}`;
  const sig = createHmac("sha256", secret).update(data).digest();
  return `${data}.${base64url(sig)}`;
};

export const verifyJwt = (
  token: string,
  secret: string,
): JwtClaims | null => {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [head, body, sig] = parts as [string, string, string];
  const data = `${head}.${body}`;
  const expected = createHmac("sha256", secret).update(data).digest();
  const got = base64urlDecode(sig);
  if (expected.length !== got.length) return null;
  if (!timingSafeEqual(expected, got)) return null;

  try {
    const payload = JSON.parse(base64urlDecode(body).toString("utf8")) as JwtClaims;
    const now = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== "number" || payload.exp < now) return null;
    return payload;
  } catch {
    return null;
  }
};
