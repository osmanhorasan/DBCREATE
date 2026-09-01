import http from "node:http";
import { createApp } from "./app";
import { createWsServer } from "./modules/ws/ws.service";
import { logger } from "./shared/logger";

const port = Number(process.env.PORT) || 3000;
const host = process.env.HOST ?? "127.0.0.1";

const start = async () => {
  if (!process.env.API_KEY?.trim()) {
    logger.fatal(
      "API_KEY tanimli degil. backend/.env.example dosyasini backend/.env olarak kopyalayin (Studio Settings varsayilan anahtari ile eslesir).",
    );
    process.exit(1);
  }

  const app = await createApp();
  const server = http.createServer(app);
  createWsServer(server);

  server.listen(port, host, () => {
    logger.info({ host, port }, `Server running at http://${host}:${port}`);
  });
  server.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EADDRINUSE") {
      logger.fatal(
        { host, port },
        `Port ${port} dolu (EADDRINUSE). Eski süreci kapatın veya PORT değiştirin.`,
      );
      process.exit(1);
    }
    logger.fatal({ err }, "server-listen-failed");
    process.exit(1);
  });
};

start().catch((error) => {
  logger.fatal({ err: error }, "server-startup-failed");
  process.exit(1);
});
