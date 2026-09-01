/**
 * Expands de/es override maps from English base strings for Studio UI prefixes.
 * Run: node scripts/i18n-expand-de-es.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const messagesPath = path.join(root, "frontend", "src", "i18n", "messages.ts");
const src = fs.readFileSync(messagesPath, "utf8");

const extractObject = (name) => {
  const marker = `const ${name}`;
  const start = src.indexOf(marker);
  if (start < 0) throw new Error(`Missing ${name}`);
  const brace = src.indexOf("{", start);
  let depth = 0;
  for (let i = brace; i < src.length; i++) {
    if (src[i] === "{") depth++;
    if (src[i] === "}") {
      depth--;
      if (depth === 0) {
        const body = src.slice(brace + 1, i);
        const entries = {};
        const re = /"([^"]+)":\s*"((?:\\.|[^"\\])*)"/g;
        let m;
        while ((m = re.exec(body))) {
          entries[m[1]] = m[2].replace(/\\"/g, '"').replace(/\\n/g, "\n");
        }
        return entries;
      }
    }
  }
  throw new Error(`Unclosed object for ${name}`);
};

const PREFIXES = [
  "shell.",
  "common.",
  "settings.",
  "projects.",
  "projectDetail.",
  "rows.",
  "restApi.",
  "members.",
  "graphql.",
  "plugins.",
  "webhooks.",
  "snapshots.",
  "export.",
  "templates.",
  "adminPanel.",
  "auth.",
  "audit.",
  "relations.",
  "external.",
  "errorCode.",
  "onboarding.",
  "runtime.",
];

const deLex = [
  [/Save/g, "Speichern"],
  [/Cancel/g, "Abbrechen"],
  [/Delete/g, "Löschen"],
  [/Create/g, "Erstellen"],
  [/Update/g, "Aktualisieren"],
  [/Refresh/g, "Aktualisieren"],
  [/Search/g, "Suchen"],
  [/Loading/g, "Wird geladen"],
  [/Project/g, "Projekt"],
  [/Projects/g, "Projekte"],
  [/Table/g, "Tabelle"],
  [/Tables/g, "Tabellen"],
  [/Row/g, "Zeile"],
  [/Rows/g, "Zeilen"],
  [/Column/g, "Spalte"],
  [/Settings/g, "Einstellungen"],
  [/Members/g, "Mitglieder"],
  [/Member/g, "Mitglied"],
  [/Role/g, "Rolle"],
  [/Plugin/g, "Plugin"],
  [/Webhook/g, "Webhook"],
  [/Snapshot/g, "Snapshot"],
  [/Export/g, "Export"],
  [/Template/g, "Vorlage"],
  [/Admin/g, "Admin"],
  [/API/g, "API"],
  [/Connection/g, "Verbindung"],
  [/Error/g, "Fehler"],
  [/Failed/g, "Fehlgeschlagen"],
  [/Success/g, "Erfolg"],
  [/Enabled/g, "Aktiviert"],
  [/Disabled/g, "Deaktiviert"],
  [/Publish/g, "Veröffentlichen"],
  [/Published/g, "Veröffentlicht"],
  [/Back/g, "Zurück"],
  [/Next/g, "Weiter"],
  [/Previous/g, "Zurück"],
  [/Add/g, "Hinzufügen"],
  [/Edit/g, "Bearbeiten"],
  [/Copy/g, "Kopieren"],
  [/Download/g, "Herunterladen"],
  [/Upload/g, "Hochladen"],
  [/Filter/g, "Filter"],
  [/Apply/g, "Anwenden"],
  [/Clear/g, "Zurücksetzen"],
  [/Yes/g, "Ja"],
  [/No/g, "Nein"],
  [/Name/g, "Name"],
  [/Description/g, "Beschreibung"],
  [/Status/g, "Status"],
  [/Actions/g, "Aktionen"],
  [/Warning/g, "Warnung"],
  [/Invite/g, "Einladen"],
  [/Remove/g, "Entfernen"],
  [/Viewer/g, "Betrachter"],
  [/Editor/g, "Bearbeiter"],
  [/Admin/g, "Administrator"],
];

const esLex = [
  [/Save/g, "Guardar"],
  [/Cancel/g, "Cancelar"],
  [/Delete/g, "Eliminar"],
  [/Create/g, "Crear"],
  [/Update/g, "Actualizar"],
  [/Refresh/g, "Actualizar"],
  [/Search/g, "Buscar"],
  [/Loading/g, "Cargando"],
  [/Project/g, "Proyecto"],
  [/Projects/g, "Proyectos"],
  [/Table/g, "Tabla"],
  [/Tables/g, "Tablas"],
  [/Row/g, "Fila"],
  [/Rows/g, "Filas"],
  [/Column/g, "Columna"],
  [/Settings/g, "Configuración"],
  [/Members/g, "Miembros"],
  [/Member/g, "Miembro"],
  [/Role/g, "Rol"],
  [/Plugin/g, "Plugin"],
  [/Webhook/g, "Webhook"],
  [/Snapshot/g, "Instantánea"],
  [/Export/g, "Exportar"],
  [/Template/g, "Plantilla"],
  [/Admin/g, "Admin"],
  [/API/g, "API"],
  [/Connection/g, "Conexión"],
  [/Error/g, "Error"],
  [/Failed/g, "Falló"],
  [/Success/g, "Éxito"],
  [/Enabled/g, "Activado"],
  [/Disabled/g, "Desactivado"],
  [/Publish/g, "Publicar"],
  [/Published/g, "Publicado"],
  [/Back/g, "Volver"],
  [/Next/g, "Siguiente"],
  [/Previous/g, "Anterior"],
  [/Add/g, "Añadir"],
  [/Edit/g, "Editar"],
  [/Copy/g, "Copiar"],
  [/Download/g, "Descargar"],
  [/Upload/g, "Subir"],
  [/Filter/g, "Filtro"],
  [/Apply/g, "Aplicar"],
  [/Clear/g, "Restablecer"],
  [/Yes/g, "Sí"],
  [/No/g, "No"],
  [/Name/g, "Nombre"],
  [/Description/g, "Descripción"],
  [/Status/g, "Estado"],
  [/Actions/g, "Acciones"],
  [/Warning/g, "Advertencia"],
  [/Invite/g, "Invitar"],
  [/Remove/g, "Quitar"],
  [/Viewer/g, "Observador"],
  [/Editor/g, "Editor"],
  [/Admin/g, "Administrador"],
];

const translate = (text, lex) => {
  let out = text;
  for (const [re, rep] of lex) out = out.replace(re, rep);
  return out;
};

const en = extractObject("en: Record<MessageKey, string>");
const existingDe = extractObject("deOverrides");
const existingEs = extractObject("esOverrides");

const shouldInclude = (key) => PREFIXES.some((p) => key.startsWith(p));

const expand = (existing, lex) => {
  const out = { ...existing };
  for (const [key, value] of Object.entries(en)) {
    if (!shouldInclude(key)) continue;
    if (out[key]) continue;
    out[key] = translate(value, lex);
  }
  return out;
};

const deExpanded = expand(existingDe, deLex);
const esExpanded = expand(existingEs, esLex);

const fmt = (obj) => {
  const lines = Object.entries(obj)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `  "${k}": ${JSON.stringify(v)},`);
  return lines.join("\n");
};

const patchBlock = (name, body) => {
  const start = src.indexOf(`const ${name}`);
  const brace = src.indexOf("{", start);
  let depth = 0;
  for (let i = brace; i < src.length; i++) {
    if (src[i] === "{") depth++;
    if (src[i] === "}") {
      depth--;
      if (depth === 0) {
        return src.slice(0, brace + 1) + "\n" + body + "\n" + src.slice(i);
      }
    }
  }
  throw new Error(`patch failed ${name}`);
};

let next = patchBlock("deOverrides", fmt(deExpanded));
const startEs = next.indexOf("const esOverrides");
const braceEs = next.indexOf("{", startEs);
let depthEs = 0;
for (let i = braceEs; i < next.length; i++) {
  if (next[i] === "{") depthEs++;
  if (next[i] === "}") {
    depthEs--;
    if (depthEs === 0) {
      next = next.slice(0, braceEs + 1) + "\n" + fmt(esExpanded) + "\n" + next.slice(i);
      break;
    }
  }
}
fs.writeFileSync(messagesPath, next);
console.log(`de overrides: ${Object.keys(deExpanded).length}, es: ${Object.keys(esExpanded).length}`);
