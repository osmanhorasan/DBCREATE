#!/usr/bin/env node
/**
 * Local/self-host health check + optional setup.
 *   node scripts/doctor.mjs
 *   node scripts/doctor.mjs --init
 *   node scripts/doctor.mjs --strict
 */
import crypto from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const EXAMPLE_API_KEY = "nocode-api-key-2026";
const MIN_SECRET_BYTES = 24;

export const defaultRoot = () =>
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const checkPort = (port) =>
  new Promise((resolve) => {
    const socket = net.createConnection({ port, host: "127.0.0.1" });
    const done = (open) => {
      socket.removeAllListeners();
      socket.destroy();
      resolve(open);
    };
    socket.setTimeout(800);
    socket.on("connect", () => done(true));
    socket.on("timeout", () => done(false));
    socket.on("error", () => done(false));
  });

export const readEnvKey = (envPath, key) => {
  if (!fs.existsSync(envPath)) return null;
  const text = fs.readFileSync(envPath, "utf8");
  const line = text.split(/\r?\n/).find((l) => l.startsWith(`${key}=`) && !l.startsWith("#"));
  return line ? line.slice(key.length + 1).trim() : null;
};

export const upsertEnvKey = (envPath, key, value) => {
  let text = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : "";
  if (text.length > 0 && !text.endsWith("\n")) text += "\n";
  const re = new RegExp(`^${key}=.*$`, "m");
  if (re.test(text)) text = text.replace(re, `${key}=${value}`);
  else text += `${key}=${value}\n`;
  fs.mkdirSync(path.dirname(envPath), { recursive: true });
  fs.writeFileSync(envPath, text, "utf8");
};

export const randomSecret = () => crypto.randomBytes(32).toString("base64url");

const copyIfMissing = (from, to, log) => {
  if (fs.existsSync(to)) return false;
  if (!fs.existsSync(from)) {
    log(`  FAIL  kaynak yok: ${from}`);
    return false;
  }
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
  log(`  OK    oluşturuldu ${path.relative(process.cwd(), to)}`);
  return true;
};

const ensureDirWritable = (dir) => {
  fs.mkdirSync(dir, { recursive: true });
  fs.accessSync(dir, fs.constants.W_OK);
};

const resolveNpmOnWindows = () => {
  try {
    const out = execFileSync("where.exe", ["npm.cmd"], {
      encoding: "utf8",
      windowsHide: true,
    });
    const first = out
      .split(/\r?\n/)
      .map((s) => s.trim())
      .find(Boolean);
    return first ?? null;
  } catch {
    return null;
  }
};

const secretStrength = (value) => {
  if (!value) return { ok: false, reason: "eksik" };
  if (value === EXAMPLE_API_KEY) return { ok: false, reason: "örnek varsayılan (nocode-api-key-2026)" };
  if (value.length < MIN_SECRET_BYTES) return { ok: false, reason: `çok kısa (<${MIN_SECRET_BYTES} karakter)` };
  return { ok: true, reason: null };
};

export const runInit = (root, log = console.log) => {
  const backendEnv = path.join(root, "backend", ".env");
  const runtimeEnv = path.join(root, "api-runtime", ".env");
  const adminEnv = path.join(root, "admin-runtime", ".env");
  copyIfMissing(path.join(root, "backend", ".env.example"), backendEnv, log);
  copyIfMissing(path.join(root, "api-runtime", ".env.example"), runtimeEnv, log);
  copyIfMissing(path.join(root, "admin-runtime", ".env.example"), adminEnv, log);

  let apiKey = readEnvKey(backendEnv, "API_KEY");
  const apiCheck = secretStrength(apiKey);
  if (!apiCheck.ok) {
    apiKey = randomSecret();
    upsertEnvKey(backendEnv, "API_KEY", apiKey);
    log("  OK    API_KEY üretildi (backend/.env). Studio Settings aynı değeri kullanmalı.");
  }

  let dataKey = readEnvKey(backendEnv, "DATA_KEY");
  const dataCheck = secretStrength(dataKey);
  if (!dataCheck.ok || dataKey === apiKey) {
    dataKey = randomSecret();
    upsertEnvKey(backendEnv, "DATA_KEY", dataKey);
    log("  OK    DATA_KEY üretildi (API_KEY'den ayrı).");
  }
};

export const runDoctor = async ({
  root = defaultRoot(),
  init = false,
  strict = false,
  checkNpm = process.platform === "win32",
  log = console.log,
} = {}) => {
  let failed = false;
  const warn = (msg) => log(`  WARN  ${msg}`);
  const fail = (msg) => {
    log(`  FAIL  ${msg}`);
    failed = true;
  };
  const ok = (msg) => log(`  OK    ${msg}`);

  log("DBCreate doctor\n");
  if (process.platform === "win32") {
    log("Windows: PATH'te C:\\Windows\\System32\\npm yerine Node.js npm.cmd kullanın.\n");
    if (checkNpm) {
      const npmPath = resolveNpmOnWindows();
      if (!npmPath) {
        warn("npm.cmd PATH'te yok.");
      } else if (/\\Windows\\System32\\/i.test(npmPath)) {
        fail(`npm System32 stub: ${npmPath}`);
      } else {
        ok(`npm ${npmPath}`);
      }
    }
  }

  if (init) {
    log("Kurulum (--init)\n");
    runInit(root, log);
    log("");
  }

  const backendEnv = path.join(root, "backend", ".env");
  const backendExample = path.join(root, "backend", ".env.example");
  const runtimeEnv = path.join(root, "api-runtime", ".env");
  const runtimeExample = path.join(root, "api-runtime", ".env.example");

  const studioPort = Number(readEnvKey(backendEnv, "PORT") ?? readEnvKey(backendExample, "PORT") ?? 3000);
  const runtimePort = Number(
    readEnvKey(runtimeEnv, "API_RUNTIME_PORT") ??
      readEnvKey(runtimeExample, "API_RUNTIME_PORT") ??
      3100,
  );
  const ports = [
    ["Studio backend", studioPort],
    ["api-runtime", runtimePort],
    ["admin-runtime", 3200],
    ["Studio UI", 5173],
  ];

  const seen = new Map();
  for (const [name, port] of ports) {
    if (!Number.isFinite(port) || port <= 0) {
      fail(`${name}: geçersiz port`);
      continue;
    }
    const prev = seen.get(port);
    if (prev) fail(`port çakışması :${port} (${prev} ve ${name})`);
    else seen.set(port, name);
    const open = await checkPort(port);
    log(`  ${open ? "LISTEN" : "free  "}  :${port}  ${name}`);
    if (open && strict) fail(`:${port} dolu — ${name} (start:all çakışır)`);
    else if (open) warn(`:${port} dolu — ${name}; yeni süreç EADDRINUSE alır`);
  }

  if (!fs.existsSync(backendEnv)) {
    fail("backend/.env yok — npm run doctor -- --init");
  }

  const apiKey = readEnvKey(backendEnv, "API_KEY") ?? readEnvKey(backendExample, "API_KEY");
  const apiCheck = secretStrength(apiKey);
  if (!apiKey) fail("API_KEY yok — backend/.env.example kopyalayın veya --init.");
  else if (!apiCheck.ok) warn(`API_KEY ${apiCheck.reason}. Üretimde --init veya openssl rand.`);
  else ok(`API_KEY tanımlı (${apiKey.slice(0, 8)}…)`);
  if (apiKey) log("        Studio Settings aynı anahtarı kullanmalı.");

  const dataKey = readEnvKey(backendEnv, "DATA_KEY");
  if (!dataKey) {
    warn("DATA_KEY yok — harici DB parolası API_KEY / sabit dev anahtarına düşer.");
  } else {
    const dataCheck = secretStrength(dataKey);
    if (!dataCheck.ok) warn(`DATA_KEY ${dataCheck.reason}.`);
    else if (dataKey === apiKey) warn("DATA_KEY = API_KEY. Ayrı tutmak daha güvenli.");
    else ok(`DATA_KEY tanımlı (${dataKey.slice(0, 8)}…)`);
  }

  const dataDir = path.join(root, "backend", "data");
  try {
    ensureDirWritable(dataDir);
    ok("backend/data yazılabilir");
  } catch {
    fail("backend/data yazılamıyor");
  }

  const databaseUrl =
    readEnvKey(backendEnv, "DATABASE_URL") ?? readEnvKey(runtimeEnv, "DATABASE_URL");
  const runtimeDatabaseUrl = readEnvKey(runtimeEnv, "DATABASE_URL");
  if (databaseUrl) {
    ok("DATABASE_URL tanımlı (Postgres runtime; SQLite atlanır)");
    if (databaseUrl && runtimeDatabaseUrl && databaseUrl !== runtimeDatabaseUrl) {
      warn("backend ve api-runtime DATABASE_URL farklı — aynı bağlantıyı kullanın.");
    } else if (databaseUrl && !runtimeDatabaseUrl) {
      warn("api-runtime/.env DATABASE_URL yok; runtime SQLite'a düşer.");
    }
  } else {
    const sqliteRel =
      readEnvKey(runtimeEnv, "SQLITE_PATH") ??
      readEnvKey(runtimeExample, "SQLITE_PATH") ??
      "../backend/data/nocode.db";
    const runtimeDbDir = path.dirname(path.resolve(path.join(root, "api-runtime"), sqliteRel));
    try {
      ensureDirWritable(runtimeDbDir);
      ok(`api-runtime SQLite dizini yazılabilir (${path.relative(root, runtimeDbDir) || "."})`);
    } catch {
      fail("api-runtime SQLite dizini yazılamıyor");
    }
  }

  return failed ? 1 : 0;
};

const isDirectRun = () => {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return pathToFileURL(path.resolve(entry)).href === import.meta.url;
  } catch {
    return false;
  }
};

if (isDirectRun()) {
  const args = new Set(process.argv.slice(2));
  if (args.has("--help") || args.has("-h")) {
    console.log(`Usage: node scripts/doctor.mjs [--init] [--strict]

  --init    Eksik .env kopyala; zayıf/örnek API_KEY ve DATA_KEY üret
  --strict  Dolu portları hata say (start:all öncesi)
`);
    process.exit(0);
  }
  const code = await runDoctor({
    root: process.env.DBCREATE_ROOT || defaultRoot(),
    init: args.has("--init"),
    strict: args.has("--strict"),
  });
  process.exit(code);
}
