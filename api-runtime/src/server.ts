import { createRuntimeApp } from "./app";
import { env } from "./config";
import { logger } from "./logger";

const start = () => {
  const app = createRuntimeApp();
  const httpServer = app.listen(env.port, env.host, () => {
    logger.info(
      { host: env.host, port: env.port },
      `API Runtime running at http://${env.host}:${env.port}`,
    );
  });
  httpServer.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EADDRINUSE") {
      logger.fatal(
        { host: env.host, port: env.port },
        `Port ${env.port} dolu (EADDRINUSE). Eski süreci kapatın veya PORT değiştirin.`,
      );
      process.exit(1);
    }
    logger.fatal({ err }, "runtime-listen-failed");
    process.exit(1);
  });
};

start();
