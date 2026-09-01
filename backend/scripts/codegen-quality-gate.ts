import { rm, mkdir, writeFile } from "node:fs/promises";
import { execSync, spawn } from "node:child_process";
import path from "node:path";
import { generateBackendProject } from "../src/modules/codegen/codegen.service";
import { getDb } from "../src/db/sqlite";

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

const smokeGeneratedApi = async (outDir: string, slug: string): Promise<void> => {
  const port = process.env.CODEGEN_SMOKE_PORT || "40199";
  const apiKey = "quality-gate-key";
  const child = spawn(process.execPath, ["dist/server.js"], {
    cwd: outDir,
    env: {
      ...process.env,
      PORT: port,
      API_KEY: apiKey,
      DATABASE_PATH: "./gate.sqlite",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  let stdout = "";
  let stderr = "";
  child.stdout?.on("data", (chunk: Buffer) => {
    stdout += chunk.toString();
  });
  child.stderr?.on("data", (chunk: Buffer) => {
    stderr += chunk.toString();
  });

  const base = `http://127.0.0.1:${port}`;
  try {
    let healthy = false;
    for (let i = 0; i < 40; i += 1) {
      if (child.exitCode !== null) {
        throw new Error(
          `Generated server exited ${child.exitCode} before health.\n${stdout}\n${stderr}`,
        );
      }
      try {
        const res = await fetch(`${base}/health`);
        if (res.ok) {
          const body = (await res.json()) as { ok?: boolean; slug?: string };
          if (body.ok !== true) {
            throw new Error(`GET /health body not ok: ${JSON.stringify(body)}`);
          }
          if (body.slug && body.slug !== slug) {
            throw new Error(`GET /health slug mismatch: ${body.slug} != ${slug}`);
          }
          healthy = true;
          break;
        }
      } catch (err) {
        if (err instanceof Error && err.message.startsWith("GET /health")) throw err;
      }
      await sleep(250);
    }
    if (!healthy) {
      throw new Error(`GET /health never succeeded.\n${stdout}\n${stderr}`);
    }

    const spec = await fetch(`${base}/openapi.json`);
    if (!spec.ok) {
      throw new Error(`GET /openapi.json failed: ${spec.status}`);
    }
    const doc = (await spec.json()) as { openapi?: string };
    if (!doc.openapi || !doc.openapi.startsWith("3.")) {
      throw new Error(`GET /openapi.json is not OpenAPI 3: ${JSON.stringify(doc).slice(0, 200)}`);
    }

    console.log(`Smoke HTTP passed on ${base} (/health + /openapi.json).`);
  } finally {
    child.kill();
    await sleep(300);
    if (child.exitCode === null) {
      child.kill();
    }
  }
};

const main = async (): Promise<void> => {
  process.env.SQLITE_PATH = process.env.SQLITE_PATH || "./data/dbcreate.db";
  const db = await getDb();
  const row = await db.get<{ project_id: string }>(
    `SELECT project_id FROM api_projects ORDER BY created_at DESC LIMIT 1`,
  );
  if (!row) {
    console.error(
      "Codegen quality gate: no api_projects row found. Run a smoke test first.",
    );
    process.exit(1);
  }

  const result = await generateBackendProject(row.project_id, "node-express");
  if (!result.ok) {
    console.error("Generator failed:", result.reason);
    process.exit(1);
  }

  const outDir = path.resolve(__dirname, "../../tmp-codegen-quality");
  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });
  for (const file of result.data.files) {
    const target = path.join(outDir, file.path);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, file.content);
  }

  console.log(`Wrote ${result.data.files.length} files to ${outDir}`);

  console.log("Running npm install...");
  execSync("npm install --no-audit --no-fund --loglevel=error", {
    cwd: outDir,
    stdio: "inherit",
  });

  console.log("Running npm run build...");
  execSync("npm run build", { cwd: outDir, stdio: "inherit" });

  console.log("Running smoke HTTP...");
  await smokeGeneratedApi(outDir, result.data.slug);

  console.log(
    `Codegen quality gate passed for project ${result.data.slug}.`,
  );
  process.exit(0);
};

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
