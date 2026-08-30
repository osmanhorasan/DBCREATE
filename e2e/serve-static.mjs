import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PORT = parseInt(process.env.PORT || "5173", 10);
const HOST = process.env.HOST || "127.0.0.1";
const DIST = path.resolve(
  fileURLToPath(import.meta.url),
  "../../frontend/dist",
);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".json": "application/json",
  ".woff2": "font/woff2",
};

http
  .createServer((req, res) => {
    let filePath = path.join(DIST, req.url?.split("?")[0] ?? "");
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(DIST, "index.html");
    }
    const ext = path.extname(filePath);
    const mimeType = MIME[ext] || "application/octet-stream";
    res.writeHead(200, { "Content-Type": mimeType });
    fs.createReadStream(filePath).pipe(res);
  })
  .listen(PORT, HOST, () => {
    console.log(`Static SPA server running on http://${HOST}:${PORT}`);
  });
