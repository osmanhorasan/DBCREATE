import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

export type CliConfig = {
  baseUrl: string;
  apiKey: string;
  token?: string;
};

const configDir = path.join(homedir(), ".dbcreate");
const configPath = path.join(configDir, "config.json");

export const loadConfig = (): CliConfig => {
  if (!existsSync(configPath)) {
    return { baseUrl: "http://localhost:3001", apiKey: "" };
  }
  try {
    const raw = readFileSync(configPath, "utf-8");
    return JSON.parse(raw) as CliConfig;
  } catch {
    return { baseUrl: "http://localhost:3001", apiKey: "" };
  }
};

export const saveConfig = (config: CliConfig): void => {
  if (!existsSync(configDir)) {
    mkdirSync(configDir, { recursive: true });
  }
  writeFileSync(configPath, JSON.stringify(config, null, 2), "utf-8");
};
