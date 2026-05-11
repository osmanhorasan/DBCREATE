import { createApp } from "./app";
import { logger } from "./shared/logger";

const port = Number(process.env.PORT) || 3000;
const host = process.env.HOST ?? "127.0.0.1";

const start = async () => {
  const app = await createApp();
  app.listen(port, host, () => {
    logger.info({ host, port }, `Server running at http://${host}:${port}`);
  });
};

start().catch((error) => {
  logger.fatal({ err: error }, "server-startup-failed");
  process.exit(1);
});
