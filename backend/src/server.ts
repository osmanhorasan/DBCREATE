import { createApp } from "./app";

const port = Number(process.env.PORT) || 3000;

const start = async () => {
  const app = await createApp();
  app.listen(port, () => {
    console.log(`Server calisiyor: http://localhost:${port}`);
  });
};

start().catch((error) => {
  console.error("Server baslatilamadi:", error);
  process.exit(1);
});
