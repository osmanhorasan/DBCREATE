import { rm, mkdir, writeFile } from "node:fs/promises";
import { execSync } from "node:child_process";
import path from "node:path";
import { generateBackendProject } from "../src/modules/codegen/codegen.service";
import { getDb } from "../src/db/sqlite";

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

  console.log(
    `Codegen quality gate passed for project ${result.data.slug}.`,
  );
  process.exit(0);
};

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
