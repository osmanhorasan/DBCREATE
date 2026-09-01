#!/usr/bin/env node
/**
 * Local/self-host health check: ports, API_KEY, SQLite path writability.
 * Windows: run via `node scripts/doctor.mjs` (not the System32 npm stub).
 */
import net from "node:net";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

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

const readEnvKey = (envPath, key) => {
  if (!fs.existsSync(envPath)) return null;
  const text = fs.readFileSync(envPath, "utf8");
  const line = text.split(/\r?\n/).find((l) => l.startsWith(`${key}=`));
  return line ? line.slice(key.length + 1).trim() : null;
};

const ports = [
  ["Studio backend", 3000],
  ["api-runtime", 3100],
  ["admin-runtime", 3200],
  ["Studio UI", 5173],
];

let failed = false;

console.log("DBCreate doctor\n");
if (process.platform === "win32") {
  console.log(
    "Windows: PATH'te C:\\Windows\\System32\\npm yerine Node.js npm.cmd kullanın.\n",
  );
}

for (const [name, port] of ports) {
  const open = await checkPort(port);
  console.log(`  ${open ? "LISTEN" : "free  "}  :${port}  ${name}`);
}

const envPath = path.join(root, "backend", ".env");
const examplePath = path.join(root, "backend", ".env.example");
const apiKey = readEnvKey(envPath, "API_KEY") ?? readEnvKey(examplePath, "API_KEY");
if (!apiKey) {
  console.log("\n  FAIL  API_KEY yok — backend/.env.example kopyalayın.");
  failed = true;
} else {
  console.log(`\n  OK    API_KEY tanımlı (${apiKey.slice(0, 8)}…)`);
  console.log("        Studio Settings aynı anahtarı kullanmalı.");
}

const dataDir = path.join(root, "backend", "data");
try {
  fs.mkdirSync(dataDir, { recursive: true });
  fs.accessSync(dataDir, fs.constants.W_OK);
  console.log("  OK    backend/data yazılabilir");
} catch {
  console.log("  FAIL  backend/data yazılamıyor");
  failed = true;
}

process.exit(failed ? 1 : 0);
