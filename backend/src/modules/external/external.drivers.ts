import type { IntrospectedColumn, IntrospectedTable } from "./external.schema";

const TYPE_MAP_PG: Record<string, string> = {
  integer: "int",
  "character varying": "string",
  character: "string",
  "double precision": "decimal",
  "timestamp without time zone": "datetime",
  "timestamp with time zone": "datetime",
  boolean: "bool",
  numeric: "decimal",
  real: "decimal",
  bigint: "bigint",
  smallint: "int",
  text: "text",
  uuid: "uuid",
  date: "date",
  json: "json",
  jsonb: "json",
};

const TYPE_MAP_MYSQL: Record<string, string> = {
  int: "int",
  tinyint: "bool",
  smallint: "int",
  mediumint: "int",
  varchar: "string",
  char: "string",
  float: "decimal",
  double: "decimal",
  decimal: "decimal",
  bigint: "bigint",
  timestamp: "datetime",
  datetime: "datetime",
  enum: "string",
  blob: "text",
  longtext: "text",
  mediumtext: "text",
  tinytext: "text",
  long: "bigint",
  year: "int",
  bit: "bool",
  json: "json",
};

const TYPE_MAP_SQLITE: Record<string, string> = {
  integer: "int",
  real: "decimal",
  text: "text",
  blob: "text",
};

const mapExternalType = (raw: string, dbType: string): string => {
  const lower = raw.toLowerCase().split("(")[0]!.trim();
  const map = dbType === "postgresql" ? TYPE_MAP_PG : dbType === "mysql" ? TYPE_MAP_MYSQL : TYPE_MAP_SQLITE;
  return map[lower] ?? "string";
};

export interface ExternalDriver {
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  test(): Promise<boolean>;
  introspect(): Promise<IntrospectedTable[]>;
  readTableRows(tableName: string): Promise<Array<Record<string, unknown>>>;
}

export const createDriver = (dbType: string, config: {
  host?: string | null | undefined;
  port?: number | null | undefined;
  database: string;
  username?: string | null | undefined;
  password?: string | null | undefined;
  sslEnabled?: boolean | undefined;
}): ExternalDriver => {
  switch (dbType) {
    case "postgresql":
      return new PostgresDriver(config);
    case "mysql":
      return new MysqlDriver(config);
    default: {
      return new SqliteFileDriver(config);
    }
  }
};

class PostgresDriver implements ExternalDriver {
  private client: import("pg").Client | null = null;
  private config: {
    host?: string | null | undefined;
    port?: number | null | undefined;
    database: string;
    username?: string | null | undefined;
    password?: string | null | undefined;
    sslEnabled?: boolean | undefined;
  };

  constructor(config: typeof this.config) {
    this.config = config;
  }

  async connect(): Promise<void> {
    const { Client } = await import("pg");
    const opts: import("pg").ClientConfig = {
      host: this.config.host ?? "localhost",
      port: this.config.port ?? 5432,
      database: this.config.database,
    };
    if (this.config.sslEnabled) opts.ssl = { rejectUnauthorized: false };
    if (this.config.username) opts.user = this.config.username;
    if (this.config.password) opts.password = this.config.password;
    this.client = new Client(opts);
    await this.client.connect();
  }

  async disconnect(): Promise<void> {
    if (this.client) {
      await this.client.end();
      this.client = null;
    }
  }

  async test(): Promise<boolean> {
    try {
      await this.connect();
      await this.disconnect();
      return true;
    } catch {
      return false;
    }
  }

  async introspect(): Promise<IntrospectedTable[]> {
    const client = this.client!;
    const schemaResult = await client.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
       ORDER BY table_name`,
    );

    const tables: IntrospectedTable[] = [];
    for (const row of schemaResult.rows) {
      const colResult = await client.query<{
        column_name: string;
        data_type: string;
        is_nullable: string;
        is_identity: string;
        column_default: string | null;
      }>(
        `SELECT column_name, data_type, is_nullable, is_identity, column_default
         FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = $1
         ORDER BY ordinal_position`,
        [row.table_name],
      );

      const columns: IntrospectedColumn[] = colResult.rows.map((c) => ({
        name: c.column_name,
        type: mapExternalType(c.data_type, "postgresql"),
        nullable: c.is_nullable === "YES",
        isPrimary: false,
        isUnique: false,
        defaultValue: c.column_default,
      }));

      const pkResult = await client.query<{ column_name: string }>(
        `SELECT kcu.column_name
         FROM information_schema.table_constraints tc
         JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name
         WHERE tc.table_schema = 'public' AND tc.table_name = $1 AND tc.constraint_type = 'PRIMARY KEY'`,
        [row.table_name],
      );
      for (const pk of pkResult.rows) {
        const col = columns.find((c) => c.name === pk.column_name);
        if (col) col.isPrimary = true;
      }

      tables.push({ name: row.table_name, columns });
    }
    return tables;
  }

  async readTableRows(tableName: string): Promise<Array<Record<string, unknown>>> {
    const client = this.client!;
    const result = await client.query(`SELECT * FROM "${tableName}"`);
    return result.rows as Array<Record<string, unknown>>;
  }
}

class MysqlDriver implements ExternalDriver {
  private connection: import("mysql2").Connection | null = null;
  private config: {
    host?: string | null | undefined;
    port?: number | null | undefined;
    database: string;
    username?: string | null | undefined;
    password?: string | null | undefined;
    sslEnabled?: boolean | undefined;
  };

  constructor(config: typeof this.config) {
    this.config = config;
  }

  async connect(): Promise<void> {
    const mysql = await import("mysql2");
    const opts: import("mysql2").ConnectionOptions = {
      host: this.config.host ?? "localhost",
      port: this.config.port ?? 3306,
      database: this.config.database,
    };
    if (this.config.sslEnabled) opts.ssl = { rejectUnauthorized: false };
    if (this.config.username) opts.user = this.config.username;
    if (this.config.password) opts.password = this.config.password;
    this.connection = mysql.createConnection(opts);
    await new Promise<void>((resolve, reject) => {
      this.connection!.connect((err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  }

  async disconnect(): Promise<void> {
    if (this.connection) {
      await new Promise<void>((resolve) => {
        this.connection!.end(() => resolve());
      });
      this.connection = null;
    }
  }

  async test(): Promise<boolean> {
    try {
      await this.connect();
      await this.disconnect();
      return true;
    } catch {
      return false;
    }
  }

  private async query(sql: string): Promise<Array<Record<string, unknown>>> {
    return new Promise((resolve, reject) => {
      this.connection!.query(sql, (err, results) => {
        if (err) reject(err);
        else resolve(results as Array<Record<string, unknown>>);
      });
    });
  }

  async introspect(): Promise<IntrospectedTable[]> {
    const db = this.config.database;
    const tablesResult = await this.query(
      `SELECT TABLE_NAME as table_name FROM information_schema.tables
       WHERE table_schema = '${db}' AND table_type = 'BASE TABLE'
       ORDER BY table_name`,
    );

    const tables: IntrospectedTable[] = [];
    for (const row of tablesResult) {
      const tableName = row.table_name as string;
      const colResult = await this.query(
        `SELECT COLUMN_NAME as column_name, DATA_TYPE as data_type,
                IS_NULLABLE as is_nullable,
                COLUMN_KEY as column_key,
                COLUMN_DEFAULT as column_default
         FROM information_schema.columns
         WHERE table_schema = '${db}' AND table_name = '${tableName}'
         ORDER BY ORDINAL_POSITION`,
      );

      const columns: IntrospectedColumn[] = colResult.map((c) => ({
        name: c.column_name as string,
        type: mapExternalType(c.data_type as string, "mysql"),
        nullable: (c.is_nullable as string) === "YES",
        isPrimary: (c.column_key as string) === "PRI",
        isUnique: (c.column_key as string) === "UNI",
        defaultValue: (c.column_default as string | null) ?? null,
      }));

      tables.push({ name: tableName, columns });
    }
    return tables;
  }

  async readTableRows(tableName: string): Promise<Array<Record<string, unknown>>> {
    const escaped = tableName.replace(/`/g, "``");
    const [rows] = await this.connection!.promise().query(
      `SELECT * FROM \`${escaped}\``,
    );
    if (!Array.isArray(rows)) return [];
    return rows as Array<Record<string, unknown>>;
  }
}

class SqliteFileDriver implements ExternalDriver {
  private db: import("sqlite").Database | null = null;
  private config: { database: string };

  constructor(config: { database: string }) {
    this.config = config;
  }

  async connect(): Promise<void> {
    const { open } = await import("sqlite");
    const sqlite3 = await import("sqlite3");
    this.db = await open({
      filename: this.config.database,
      driver: sqlite3.default.Database,
    });
    await this.db.exec("PRAGMA journal_mode = WAL");
  }

  async disconnect(): Promise<void> {
    if (this.db) {
      await this.db.close();
      this.db = null;
    }
  }

  async test(): Promise<boolean> {
    try {
      await this.connect();
      if (this.db) await this.db.get("SELECT 1");
      await this.disconnect();
      return true;
    } catch {
      return false;
    }
  }

  async introspect(): Promise<IntrospectedTable[]> {
    const db = this.db!;
    const tables: Array<{ name: string }> = await db.all(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    );
    const result: IntrospectedTable[] = [];

    for (const t of tables) {
      const colInfo: Array<{
        name: string;
        type: string;
        notnull: number;
        pk: number;
      }> = await db.all(`PRAGMA table_info("${t.name}")`);

      const columns: IntrospectedColumn[] = colInfo.map((c) => ({
        name: c.name,
        type: mapExternalType(c.type, "sqlite"),
        nullable: c.notnull === 0,
        isPrimary: c.pk > 0,
        isUnique: false,
        defaultValue: null,
      }));

      result.push({ name: t.name, columns });
    }
    return result;
  }

  async readTableRows(tableName: string): Promise<Array<Record<string, unknown>>> {
    const db = this.db!;
    return db.all(`SELECT * FROM "${tableName}"`);
  }
}
