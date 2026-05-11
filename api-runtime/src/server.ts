import { createRuntimeApp } from "./app";
import { env } from "./config";
import { logger } from "./logger";

const start = () => {
  const app = createRuntimeApp();
  app.listen(env.port, env.host, () => {
    logger.info(
      { host: env.host, port: env.port },
      `API Runtime running at http://${env.host}:${env.port}`,
    );
  });
};

start();
