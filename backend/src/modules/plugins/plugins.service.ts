import { randomUUID } from "node:crypto";
import path from "node:path";
import { Worker } from "node:worker_threads";
import { getDb } from "../../db/sqlite";
import { env } from "../../config/env";
import type { PluginHook, PluginRow } from "./plugins.schema";

const parseRow = (row: PluginRow) => ({
  id: row.id,
  projectId: row.project_id,
  name: row.name,
  description: row.description,
  code: row.code,
  active: Boolean(row.active),
  hook: row.hook,
  order: row.order_num,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export const listPlugins = async (projectId: string) => {
  const db = await getDb();
  const rows = await db.all<PluginRow[]>(
    "SELECT * FROM plugins WHERE project_id = ? ORDER BY order_num ASC, created_at ASC",
    projectId,
  );
  return rows.map(parseRow);
};

export const getPlugin = async (projectId: string, pluginId: string) => {
  const db = await getDb();
  const row = await db.get<PluginRow>(
    "SELECT * FROM plugins WHERE id = ? AND project_id = ?",
    pluginId,
    projectId,
  );
  return row ? parseRow(row) : null;
};

export const createPlugin = async (
  projectId: string,
  data: { name: string; description?: string | undefined; code: string; active?: boolean | undefined; hook: PluginHook; order?: number | undefined },
) => {
  const db = await getDb();
  const id = randomUUID();
  const now = new Date().toISOString();
  await db.run(
    `INSERT INTO plugins (id, project_id, name, description, code, active, hook, order_num, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    projectId,
    data.name,
    data.description ?? "",
    data.code,
    data.active !== false ? 1 : 0,
    data.hook,
    data.order ?? 0,
    now,
    now,
  );
  return getPlugin(projectId, id);
};

export const updatePlugin = async (
  projectId: string,
  pluginId: string,
  data: { name?: string | undefined; description?: string | undefined; code?: string | undefined; active?: boolean | undefined; hook?: PluginHook | undefined; order?: number | undefined },
) => {
  const db = await getDb();
  const existing = await getPlugin(projectId, pluginId);
  if (!existing) return null;

  const now = new Date().toISOString();
  const fields: string[] = [];
  const values: unknown[] = [];

  if (data.name !== undefined) { fields.push("name = ?"); values.push(data.name); }
  if (data.description !== undefined) { fields.push("description = ?"); values.push(data.description); }
  if (data.code !== undefined) { fields.push("code = ?"); values.push(data.code); }
  if (data.active !== undefined) { fields.push("active = ?"); values.push(data.active ? 1 : 0); }
  if (data.hook !== undefined) { fields.push("hook = ?"); values.push(data.hook); }
  if (data.order !== undefined) { fields.push("order_num = ?"); values.push(data.order); }

  if (fields.length === 0) return existing;

  fields.push("updated_at = ?");
  values.push(now);
  values.push(pluginId);
  values.push(projectId);

  await db.run(
    `UPDATE plugins SET ${fields.join(", ")} WHERE id = ? AND project_id = ?`,
    ...values,
  );
  return getPlugin(projectId, pluginId);
};

export const deletePlugin = async (projectId: string, pluginId: string) => {
  const db = await getDb();
  const result = await db.run(
    "DELETE FROM plugins WHERE id = ? AND project_id = ?",
    pluginId,
    projectId,
  );
  return (result.changes ?? 0) > 0;
};

export const loadActivePlugins = async (projectId: string, hook: PluginHook) => {
  const db = await getDb();
  const rows = await db.all<PluginRow[]>(
    "SELECT * FROM plugins WHERE project_id = ? AND hook = ? AND active = 1 ORDER BY order_num ASC, created_at ASC",
    projectId,
    hook,
  );
  return rows.map(parseRow);
};

type PluginContext = {
  data?: Record<string, unknown>;
  previousData?: Record<string, unknown>;
  rowId?: string;
  tableId?: string;
};

const escapeSandbox = (code: string): boolean => {
  const dangerous = ["require(", "import(", "eval(", "Function(", "process.", "globalThis", "__proto__", "constructor"];
  for (const d of dangerous) {
    if (code.includes(d)) return true;
  }
  return false;
};

const WORKER_PATH = path.join(__dirname, "pluginWorker.js");
const PLUGIN_TIMEOUT_MS = 5000;

const serializeCtx = (context: PluginContext): PluginContext =>
  JSON.parse(JSON.stringify(context)) as PluginContext;

export const executePlugin = async (
  code: string,
  context: PluginContext,
): Promise<{ ok: true; data?: unknown } | { ok: false; error: string }> => {
  if (!env.pluginEnabled) {
    return { ok: false, error: "Plugin execution is disabled (PLUGIN_ENABLED=false)" };
  }
  if (escapeSandbox(code)) {
    return { ok: false, error: "Plugin code contains forbidden patterns" };
  }

  let ctx: PluginContext;
  try {
    ctx = serializeCtx(context);
  } catch {
    return { ok: false, error: "Plugin context could not be serialized" };
  }

  return new Promise((resolve) => {
    let settled = false;
    let worker: Worker | undefined;
    const timer = setTimeout(() => {
      finish({ ok: false, error: "Plugin execution timed out" });
    }, PLUGIN_TIMEOUT_MS);

    const finish = (result: { ok: true; data?: unknown } | { ok: false; error: string }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      void worker?.terminate();
      resolve(result);
    };

    try {
      worker = new Worker(WORKER_PATH, { workerData: { code, ctx } });
    } catch (err) {
      finish({ ok: false, error: err instanceof Error ? err.message : String(err) });
      return;
    }

    worker.once("message", (msg: { ok?: boolean; data?: unknown; error?: string }) => {
      if (msg && msg.ok) finish({ ok: true, data: msg.data });
      else finish({ ok: false, error: typeof msg?.error === "string" ? msg.error : "Plugin failed" });
    });
    worker.once("error", (err) => {
      finish({ ok: false, error: err instanceof Error ? err.message : String(err) });
    });
    worker.once("exit", (exitCode) => {
      if (!settled && exitCode !== 0) {
        finish({ ok: false, error: `Plugin worker exited (${exitCode})` });
      }
    });
  });
};

export const executeHookPlugins = async (
  projectId: string,
  tableId: string,
  hook: PluginHook,
  context: PluginContext,
): Promise<{ ok: true; data?: unknown } | { ok: false; error: string }> => {
  const plugins = await loadActivePlugins(projectId, hook);
  let currentCtx = { ...context, tableId };

  for (const plugin of plugins) {
    const result = await executePlugin(plugin.code, currentCtx);
    if (!result.ok) return result;

    if ((hook === "beforeInsert" || hook === "beforeUpdate" || hook === "afterRead") && result.data && typeof result.data === "object") {
      currentCtx = { ...currentCtx, data: result.data as Record<string, unknown> };
    }
  }

  return { ok: true, data: currentCtx.data ?? context.data };
};
