import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { randomSecret, readEnvKey, runDoctor, runInit, upsertEnvKey } from "./doctor.mjs";

const fixtureRoot = () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dbcreate-doctor-"));
  for (const dir of ["backend", "api-runtime", "admin-runtime"]) {
    fs.mkdirSync(path.join(root, dir), { recursive: true });
  }
  fs.writeFileSync(
    path.join(root, "backend", ".env.example"),
    "PORT=3000\nAPI_KEY=nocode-api-key-2026\nDATA_KEY=nocode-api-key-2026\n",
  );
  fs.writeFileSync(
    path.join(root, "api-runtime", ".env.example"),
    "API_RUNTIME_PORT=3100\nSQLITE_PATH=../backend/data/nocode.db\n",
  );
  fs.writeFileSync(
    path.join(root, "admin-runtime", ".env.example"),
    "VITE_STUDIO_BASE_URL=http://127.0.0.1:3000\n",
  );
  return root;
};

const capture = async (fn) => {
  const lines = [];
  const code = await fn((msg) => lines.push(String(msg)));
  return { code, text: lines.join("\n") };
};

test("upsertEnvKey inserts and replaces", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "env-"));
  const file = path.join(dir, ".env");
  upsertEnvKey(file, "API_KEY", "one");
  assert.equal(readEnvKey(file, "API_KEY"), "one");
  upsertEnvKey(file, "API_KEY", "two");
  assert.equal(readEnvKey(file, "API_KEY"), "two");
  upsertEnvKey(file, "DATA_KEY", "dk");
  assert.equal(readEnvKey(file, "DATA_KEY"), "dk");
});

test("--init copies env and replaces example secrets", async () => {
  const root = fixtureRoot();
  const { text } = await capture((log) => {
    runInit(root, log);
    return 0;
  });
  const backendEnv = path.join(root, "backend", ".env");
  assert.equal(fs.existsSync(backendEnv), true);
  assert.equal(fs.existsSync(path.join(root, "api-runtime", ".env")), true);
  const apiKey = readEnvKey(backendEnv, "API_KEY");
  const dataKey = readEnvKey(backendEnv, "DATA_KEY");
  assert.ok(apiKey && apiKey !== "nocode-api-key-2026");
  assert.ok(dataKey && dataKey !== apiKey);
  assert.match(text, /API_KEY üretildi/);
  assert.match(text, /DATA_KEY üretildi/);
});

test("doctor fails without backend/.env", async () => {
  const root = fixtureRoot();
  const { code, text } = await capture((log) => runDoctor({ root, log, checkNpm: false }));
  assert.equal(code, 1);
  assert.match(text, /backend\/.env yok/);
});

test("doctor passes after --init with strong keys", async () => {
  const root = fixtureRoot();
  runInit(root, () => {});
  const { code, text } = await capture((log) => runDoctor({ root, log, checkNpm: false }));
  assert.equal(code, 0, text);
  assert.match(text, /API_KEY tanımlı/);
  assert.match(text, /DATA_KEY tanımlı/);
  assert.match(text, /backend\/data yazılabilir/);
});

test("configured port collision fails", async () => {
  const root = fixtureRoot();
  runInit(root, () => {});
  upsertEnvKey(path.join(root, "backend", ".env"), "PORT", "3100");
  upsertEnvKey(path.join(root, "api-runtime", ".env"), "API_RUNTIME_PORT", "3100");
  const { code, text } = await capture((log) => runDoctor({ root, log, checkNpm: false }));
  assert.equal(code, 1);
  assert.match(text, /port çakışması :3100/);
});

test("randomSecret is unique and long", () => {
  const a = randomSecret();
  const b = randomSecret();
  assert.notEqual(a, b);
  assert.ok(a.length >= 32);
});
