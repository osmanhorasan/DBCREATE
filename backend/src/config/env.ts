export const env = {
  port: Number(process.env.PORT) || 3000,
  apiKey: process.env.API_KEY || "",
  sqlitePath: process.env.SQLITE_PATH || "./data/nocode.db",
};
