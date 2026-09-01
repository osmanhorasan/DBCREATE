import { MYSQL_TYPES } from "./mysql.generator";
import { POSTGRES_TYPES } from "./postgres.generator";
import { SQLITE_TYPES } from "./sqlite.generator";

export type Dialect = "mysql" | "postgres" | "sqlite";
export type CanonicalType =
  | "string"
  | "text"
  | "int"
  | "bigint"
  | "decimal"
  | "bool"
  | "date"
  | "datetime"
  | "json"
  | "uuid"
  | "media";

export const TYPE_MAPS: Record<Dialect, Record<CanonicalType, string>> = {
  mysql: MYSQL_TYPES,
  postgres: POSTGRES_TYPES,
  sqlite: SQLITE_TYPES,
};

export const quoteIdentifier = (dialect: Dialect, value: string) =>
  dialect === "mysql" ? `\`${value}\`` : `"${value}"`;

export const mapType = (dialect: Dialect, type: string) =>
  (TYPE_MAPS[dialect] as Record<string, string>)[type] ?? "TEXT";
