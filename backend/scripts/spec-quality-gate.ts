import { openApiDocument } from "../src/openapi";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const specPath = join(__dirname, "..", "openapi.json");
const generated = JSON.stringify(openApiDocument, null, 2) + "\n";

let existing = "";
try {
  existing = readFileSync(specPath, "utf-8");
} catch {
  console.log("openapi.json not found — writing fresh copy.");
  writeFileSync(specPath, generated, "utf-8");
  process.exit(0);
}

if (generated === existing) {
  console.log("✓ openapi.json is up to date.");
  process.exit(0);
}

console.log("✗ openapi.json is out of date. Regenerate with: npm run spec:build");
const genLines = generated.split("\n");
const extLines = existing.split("\n");
for (let i = 0; i < Math.max(genLines.length, extLines.length); i++) {
  if (genLines[i] !== extLines[i]) {
    console.log(`  First difference at line ${i + 1}:`);
    console.log(`  - expected: ${extLines[i]?.slice(0, 120)}`);
    console.log(`  + actual:   ${genLines[i]?.slice(0, 120)}`);
    break;
  }
}
process.exit(1);
