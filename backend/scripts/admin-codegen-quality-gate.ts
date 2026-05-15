import { rm, mkdir, writeFile } from "node:fs/promises";
import { execSync } from "node:child_process";
import path from "node:path";
import { generateAdminProject } from "../src/modules/adminCodegen/adminCodegen.service";
import { getDb } from "../src/db/sqlite";

/**
 * Uretilen admin paneli scaffold'unu temp klasore yazip
 * `npm install && npm run build`'i calistirir. Hata kodu farkliysa
 * process.exit(1) ile sona erer.
 *
 * Calistirma:
 *   npm --prefix backend run codegen:quality-gate:admin
 *
 * Veritabaninda en az 1 admin_projects satiri bulunmali (Studio'da paneli aciniz).
 */
const main = async (): Promise<void> => {
  process.env.SQLITE_PATH = process.env.SQLITE_PATH || "./data/dbcreate.db";
  const db = await getDb();
  const row = await db.get<{ project_id: string }>(
    `SELECT project_id FROM admin_projects ORDER BY created_at DESC LIMIT 1`,
  );
  if (!row) {
    console.error(
      "Admin codegen quality gate: no admin_projects row found. Enable an admin panel first.",
    );
    process.exit(1);
  }

  const result = await generateAdminProject(row.project_id, "react-vite");
  if (!result.ok) {
    console.error("Admin generator failed:", result.reason);
    process.exit(1);
  }

  const outDir = path.resolve(__dirname, "../../tmp-admin-codegen-quality");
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
    `Admin codegen quality gate passed for slug "${result.data.slug}".`,
  );
  process.exit(0);
};

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
