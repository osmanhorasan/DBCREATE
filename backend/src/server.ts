import { createApp } from "./app";

const port = Number(process.env.PORT) || 3000;
const host = process.env.HOST ?? "127.0.0.1";

const start = async () => {
  const app = await createApp();
  app.listen(port, host, () => {
    console.log(`Server calisiyor: http://${host}:${port}`);
  });
};

start().catch((error) => {
  console.error("Server baslatilamadi:", error);
  process.exit(1);
});
