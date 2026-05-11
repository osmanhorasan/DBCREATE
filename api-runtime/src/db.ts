import path from "node:path";
import sqlite3 from "sqlite3";
import { Database, open } from "sqlite";
import { env } from "./config";

let db: Database | null = null;

export const getDb = async (): Promise<Database> => {
  if (db) return db;
  const filename = path.resolve(process.cwd(), env.sqlitePath);
  db = await open({ filename, driver: sqlite3.Database });
  await db.exec("PRAGMA foreign_keys = ON;");
  return db;
};
