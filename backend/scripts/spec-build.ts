import { openApiDocument } from "../src/openapi";
import { writeFileSync } from "node:fs";
import { join } from "node:path";

const specPath = join(__dirname, "..", "openapi.json");
writeFileSync(specPath, JSON.stringify(openApiDocument, null, 2) + "\n", "utf-8");
console.log("✓ openapi.json written");
