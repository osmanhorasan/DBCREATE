const fs = require("fs");
const c = fs.readFileSync("src/i18n/messages.ts", "utf8");
const s = c.indexOf("const tr = {") + 12;
const e = c.indexOf("} as const;", s);
const b = c.slice(s, e);
const lines = b.split("\n").filter((l) => l.includes('"'));
const trKeys = new Set(
  lines.map((l) => l.trim().split(":")[0].replace(/"/g, "").trim()),
);

const wrong = [
  "settings.password.title",
  "projects.card.confirmDelete",
  "projects.card.confirmDeleteDescription",
  "tables.title",
  "tables.create.title",
  "tables.create.submit",
  "tables.tableCard.deleteConfirm",
  "tables.schema.title",
  "tables.schema.addColumn",
  "tables.schema.deleteColumn",
  "rows.title",
  "audit.export",
  "export.title",
  "export.json",
  "export.csv",
  "export.sql",
  "onboarding.welcome.title",
  "onboarding.welcome.description",
];

for (const w of wrong) {
  const parts = w.split(".");
  if (parts.length >= 2) {
    const prefix = parts.slice(0, -1).join(".");
    const matches = lines.filter((l) =>
      l.trim().startsWith('"' + prefix + "."),
    );
    if (matches.length > 0) {
      const keys = matches.map((l) =>
        l.trim().split(":")[0].replace(/"/g, "").trim(),
      );
      console.log(w, "->", keys[0], keys.length > 1 ? "(+" + (keys.length - 1) + " more)" : "");
    }
  }
}
