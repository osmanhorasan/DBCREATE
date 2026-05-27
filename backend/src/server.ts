import http from "node:http";
import { createApp } from "./app";
import { createWsServer } from "./modules/ws/ws.service";
import { logger } from "./shared/logger";

const port = Number(process.env.PORT) || 3000;
const host = process.env.HOST ?? "127.0.0.1";

const start = async () => {
  const app = await createApp();
  const server = http.createServer(app);
  createWsServer(server);

  server.listen(port, host, () => {
    logger.info({ host, port }, `Server running at http://${host}:${port}`);
  });
};

start().catch((error) => {
  logger.fatal({ err: error }, "server-startup-failed");
  process.exit(1);
});
