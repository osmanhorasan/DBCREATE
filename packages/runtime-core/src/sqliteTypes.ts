export const SQLITE_SQL_TYPES: Record<string, string> = {
  string: "TEXT",
  text: "TEXT",
  int: "INTEGER",
  bigint: "INTEGER",
  decimal: "REAL",
  bool: "INTEGER",
  date: "TEXT",
  datetime: "TEXT",
  json: "TEXT",
  uuid: "TEXT",
  media: "TEXT",
};

export const sqliteSqlType = (canonical: string): string =>
  SQLITE_SQL_TYPES[canonical] ?? "TEXT";
