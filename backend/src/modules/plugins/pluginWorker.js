"use strict";

const { parentPort, workerData } = require("node:worker_threads");
const vm = require("node:vm");

const code = typeof workerData?.code === "string" ? workerData.code : "";
const ctx = workerData?.ctx ?? {};

try {
  const sandbox = { ctx, __result: undefined };
  vm.createContext(sandbox, { codeGeneration: { strings: false, wasm: false } });
  const script = new vm.Script(
    `"use strict"; __result = (function(ctx){\n${code}\n})(ctx);`,
    { filename: "plugin.js" },
  );
  script.runInContext(sandbox, { timeout: 5000, displayErrors: true });
  parentPort.postMessage({ ok: true, data: sandbox.__result });
} catch (err) {
  parentPort.postMessage({
    ok: false,
    error: err instanceof Error ? err.message : String(err),
  });
}
