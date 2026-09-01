export const PG_SQL_TYPES: Record<string, string> = {
  string: "TEXT",
  text: "TEXT",
  int: "INTEGER",
  bigint: "BIGINT",
  decimal: "NUMERIC(18,2)",
  bool: "BOOLEAN",
  date: "DATE",
  datetime: "TIMESTAMPTZ",
  json: "JSONB",
  uuid: "UUID",
  media: "TEXT",
};

export const pgSqlType = (canonical: string): string =>
  PG_SQL_TYPES[canonical] ?? "TEXT";

export const normalizePgType = (udtOrDataType: string): string => {
  const t = (udtOrDataType ?? "").trim().toLowerCase();
  if (t === "int4" || t === "integer" || t === "int") return "INTEGER";
  if (t === "int8" || t === "bigint") return "BIGINT";
  if (t === "numeric" || t === "decimal") return "NUMERIC(18,2)";
  if (t === "bool" || t === "boolean") return "BOOLEAN";
  if (t === "date") return "DATE";
  if (t === "timestamptz" || t === "timestamp" || t === "timestamp without time zone" || t === "timestamp with time zone") {
    return "TIMESTAMPTZ";
  }
  if (t === "jsonb" || t === "json") return "JSONB";
  if (t === "uuid") return "UUID";
  if (t === "varchar" || t === "character varying" || t === "text" || t === "citext") return "TEXT";
  return t.toUpperCase();
};
