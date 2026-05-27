import { Client } from "@dbcreate/client";
import type { CliConfig } from "./config.js";

export const createClient = (config: CliConfig): Client => {
  const client = new Client({ baseUrl: config.baseUrl, apiKey: config.apiKey });
  if (config.token) client.setToken(config.token);
  return client;
};

export const requireAuth = async (client: Client): Promise<void> => {
  try {
    await client.auth.me();
  } catch {
    console.error("Not authenticated. Run `dbcreate login` first.");
    process.exit(1);
  }
};
