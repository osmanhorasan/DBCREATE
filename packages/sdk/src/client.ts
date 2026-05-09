import type {
  ApiResponse,
  AuditEntry,
  AuditStats,
  AuthSession,
  AuthUser,
  CanonicalType,
  Column,
  Dialect,
  FilterGroup,
  Index,
  ListMeta,
  Project,
  Relation,
  Row,
  SearchRequest,
  Snapshot,
  SnapshotDiffResult,
  SortSpec,
  Table,
  TemplateInfo,
  UserTemplate,
  UserTemplateSchema,
} from "./types";

export class ApiClientError extends Error {
  status: number;
  details?: unknown;
  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.details = details;
  }
}

export type ClientOptions = {
  baseUrl: string;
  apiKey: string;
  token?: string;
  fetchImpl?: typeof fetch;
};

type RequestOptions = {
  method?: string;
  query?: Record<string, string | number | boolean | undefined>;
  body?: unknown;
  raw?: boolean;
  signal?: AbortSignal;
  responseType?: "json" | "text" | "stream";
};

const buildQuery = (query?: Record<string, string | number | boolean | undefined>): string => {
  if (!query) return "";
  const parts: string[] = [];
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null) continue;
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  }
  return parts.length > 0 ? `?${parts.join("&")}` : "";
};

export class Client {
  private baseUrl: string;
  private apiKey: string;
  private token: string | null;
  private fetchImpl: typeof fetch;

  constructor(opts: ClientOptions) {
    this.baseUrl = opts.baseUrl.replace(/\/$/, "");
    this.apiKey = opts.apiKey;
    this.token = opts.token ?? null;
    const baseFetch = opts.fetchImpl ?? fetch;
    this.fetchImpl = baseFetch.bind(globalThis);
  }

  setToken(token: string | null) {
    this.token = token;
  }

  getToken(): string | null {
    return this.token;
  }

  buildUrl(path: string, query?: RequestOptions["query"]): string {
    return `${this.baseUrl}${path}${buildQuery(query)}`;
  }

  buildHeaders(extra?: Record<string, string>): HeadersInit {
    const headers: Record<string, string> = {
      "x-api-key": this.apiKey,
      ...extra,
    };
    if (this.token) {
      headers["authorization"] = `Bearer ${this.token}`;
    }
    return headers;
  }

  private async request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
    const url = this.buildUrl(path, opts.query);
    const headers: Record<string, string> = {
      "x-api-key": this.apiKey,
      Accept: "application/json",
    };
    if (this.token) headers["authorization"] = `Bearer ${this.token}`;
    if (opts.body !== undefined) headers["content-type"] = "application/json";

    const fetchOpts: RequestInit = {
      method: opts.method ?? "GET",
      headers,
    };
    if (opts.body !== undefined) fetchOpts.body = JSON.stringify(opts.body);
    if (opts.signal) fetchOpts.signal = opts.signal;

    const response = await this.fetchImpl(url, fetchOpts);

    if (opts.responseType === "stream" || opts.responseType === "text") {
      if (!response.ok) {
        const text = await response.text();
        throw new ApiClientError(text || response.statusText, response.status);
      }
      return (opts.responseType === "stream" ? response : await response.text()) as unknown as T;
    }

    const json = (await response.json()) as ApiResponse<unknown>;

    if (!response.ok || (json && "ok" in json && json.ok === false)) {
      const message = json && "error" in json ? json.error : response.statusText;
      const details = json && "details" in json ? json.details : undefined;
      throw new ApiClientError(message ?? "Request failed", response.status, details);
    }

    if (opts.raw) return json as unknown as T;
    return (json as { data: T }).data;
  }

  // ---------- HEALTH ----------
  async health(): Promise<{ ok: boolean; db: string }> {
    const url = this.buildUrl("/health");
    const res = await this.fetchImpl(url);
    return res.json();
  }

  // ---------- AUTH ----------
  auth = {
    register: (input: { email: string; password: string }) =>
      this.request<AuthSession>("/api/auth/register", { method: "POST", body: input }),
    login: (input: { email: string; password: string }) =>
      this.request<AuthSession>("/api/auth/login", { method: "POST", body: input }),
    refresh: () => this.request<AuthSession>("/api/auth/refresh", { method: "POST" }),
    logout: () => this.request<{ loggedOut: boolean }>("/api/auth/logout", { method: "POST" }),
    me: () => this.request<{ user: AuthUser }>("/api/auth/me"),
    changePassword: (input: { currentPassword: string; newPassword: string }) =>
      this.request<AuthSession>("/api/auth/me/password", { method: "PATCH", body: input }),
  };

  // ---------- PROJECTS ----------
  projects = {
    list: () => this.request<Project[]>("/api/projects"),
    get: (id: string) => this.request<Project>(`/api/projects/${id}`),
    create: (input: { name: string }) =>
      this.request<Project>("/api/projects", { method: "POST", body: input }),
    rename: (id: string, name: string) =>
      this.request<Project>(`/api/projects/${id}`, { method: "PATCH", body: { name } }),
    delete: (id: string) =>
      this.request<null>(`/api/projects/${id}`, { method: "DELETE" }),
  };

  // ---------- TABLES ----------
  tables = {
    list: (projectId: string) =>
      this.request<Table[]>(`/api/projects/${projectId}/tables`),
    get: (projectId: string, tableId: string) =>
      this.request<Table>(`/api/projects/${projectId}/tables/${tableId}`),
    create: (projectId: string, input: { name: string }) =>
      this.request<Table>(`/api/projects/${projectId}/tables`, { method: "POST", body: input }),
    rename: (projectId: string, tableId: string, name: string) =>
      this.request<Table>(`/api/projects/${projectId}/tables/${tableId}`, {
        method: "PATCH",
        body: { name },
      }),
    delete: (projectId: string, tableId: string) =>
      this.request<null>(`/api/projects/${projectId}/tables/${tableId}`, { method: "DELETE" }),
  };

  // ---------- COLUMNS ----------
  columns = {
    list: (projectId: string, tableId: string) =>
      this.request<Column[]>(`/api/projects/${projectId}/tables/${tableId}/columns`),
    get: (projectId: string, tableId: string, columnId: string) =>
      this.request<Column>(`/api/projects/${projectId}/tables/${tableId}/columns/${columnId}`),
    create: (
      projectId: string,
      tableId: string,
      input: {
        name: string;
        type: CanonicalType | string;
        nullable?: boolean;
        isPrimary?: boolean;
        isUnique?: boolean;
        defaultValue?: string | null;
        sortOrder?: number;
      },
    ) =>
      this.request<Column>(`/api/projects/${projectId}/tables/${tableId}/columns`, {
        method: "POST",
        body: input,
      }),
    update: (
      projectId: string,
      tableId: string,
      columnId: string,
      input: Partial<{
        name: string;
        type: string;
        nullable: boolean;
        isPrimary: boolean;
        isUnique: boolean;
        defaultValue: string | null;
        sortOrder: number;
      }>,
    ) =>
      this.request<Column>(`/api/projects/${projectId}/tables/${tableId}/columns/${columnId}`, {
        method: "PATCH",
        body: input,
      }),
    delete: (projectId: string, tableId: string, columnId: string) =>
      this.request<null>(`/api/projects/${projectId}/tables/${tableId}/columns/${columnId}`, {
        method: "DELETE",
      }),
  };

  // ---------- INDEXES ----------
  indexes = {
    list: (projectId: string, tableId: string) =>
      this.request<Index[]>(`/api/projects/${projectId}/tables/${tableId}/indexes`),
    create: (
      projectId: string,
      tableId: string,
      input: { name: string; columnIds: string[]; isUnique?: boolean },
    ) =>
      this.request<Index>(`/api/projects/${projectId}/tables/${tableId}/indexes`, {
        method: "POST",
        body: input,
      }),
    delete: (projectId: string, tableId: string, indexId: string) =>
      this.request<null>(`/api/projects/${projectId}/tables/${tableId}/indexes/${indexId}`, {
        method: "DELETE",
      }),
  };

  // ---------- RELATIONS ----------
  relations = {
    list: (projectId: string) =>
      this.request<Relation[]>(`/api/projects/${projectId}/tables/relations/all`),
    create: (
      projectId: string,
      input: {
        sourceTableId: string;
        sourceColumnId: string;
        targetTableId: string;
        targetColumnId: string;
        onDeleteAction?: string;
        onUpdateAction?: string;
      },
    ) =>
      this.request<Relation>(`/api/projects/${projectId}/tables/relations/all`, {
        method: "POST",
        body: input,
      }),
    delete: (projectId: string, relationId: string) =>
      this.request<null>(`/api/projects/${projectId}/tables/relations/all/${relationId}`, {
        method: "DELETE",
      }),
  };

  // ---------- ROWS ----------
  rows = {
    list: (
      projectId: string,
      tableId: string,
      query: {
        limit?: number;
        offset?: number;
        sortBy?: string;
        sortDir?: "asc" | "desc";
        filterField?: string;
        filterOp?: string;
        filterValue?: string;
      } = {},
    ) =>
      this.request<Row[]>(`/api/projects/${projectId}/tables/${tableId}/rows`, {
        query,
        raw: false,
      }) as Promise<Row[]>,
    listWithMeta: async (
      projectId: string,
      tableId: string,
      query: {
        limit?: number;
        offset?: number;
        sortBy?: string;
        sortDir?: "asc" | "desc";
        filterField?: string;
        filterOp?: string;
        filterValue?: string;
      } = {},
    ): Promise<{ data: Row[]; meta: ListMeta & Record<string, unknown> }> => {
      const json = await this.request<{ data: Row[]; meta: ListMeta }>(
        `/api/projects/${projectId}/tables/${tableId}/rows`,
        { query, raw: true },
      );
      return json as unknown as { data: Row[]; meta: ListMeta & Record<string, unknown> };
    },
    get: (projectId: string, tableId: string, rowId: string) =>
      this.request<Row>(`/api/projects/${projectId}/tables/${tableId}/rows/${rowId}`),
    create: (projectId: string, tableId: string, data: Record<string, unknown>) =>
      this.request<Row>(`/api/projects/${projectId}/tables/${tableId}/rows`, {
        method: "POST",
        body: { data },
      }),
    update: (projectId: string, tableId: string, rowId: string, data: Record<string, unknown>) =>
      this.request<Row>(`/api/projects/${projectId}/tables/${tableId}/rows/${rowId}`, {
        method: "PATCH",
        body: { data },
      }),
    delete: (projectId: string, tableId: string, rowId: string) =>
      this.request<null>(`/api/projects/${projectId}/tables/${tableId}/rows/${rowId}`, {
        method: "DELETE",
      }),
    bulk: (
      projectId: string,
      tableId: string,
      rows: Array<Record<string, unknown>>,
      continueOnError = false,
    ) =>
      this.request<{
        inserted: Array<{ index: number; id: string }>;
        failed: Array<{ index: number; error: string }>;
      }>(`/api/projects/${projectId}/tables/${tableId}/rows/bulk`, {
        method: "POST",
        body: { rows, continueOnError },
      }),
    bulkDelete: (projectId: string, tableId: string, ids: string[]) =>
      this.request<{ deleted: number }>(
        `/api/projects/${projectId}/tables/${tableId}/rows/bulk-delete`,
        { method: "POST", body: { ids } },
      ),
    search: async (
      projectId: string,
      tableId: string,
      input: SearchRequest,
    ): Promise<{
      data: Row[];
      meta: ListMeta & { sort: SortSpec; filter: FilterGroup | null };
    }> => {
      const json = await this.request<{
        data: Row[];
        meta: ListMeta & { sort: SortSpec; filter: FilterGroup | null };
      }>(`/api/projects/${projectId}/tables/${tableId}/rows/search`, {
        method: "POST",
        body: input,
        raw: true,
      });
      return json as unknown as {
        data: Row[];
        meta: ListMeta & { sort: SortSpec; filter: FilterGroup | null };
      };
    },
  };

  // ---------- EXPORT ----------
  exportApi = {
    json: (projectId: string) =>
      this.request<{ projectId: string; tables: unknown[] }>(`/api/projects/${projectId}/export/json`),
    csvAll: (projectId: string) =>
      this.request<{ projectId: string; files: Array<{ table: string; csv: string }> }>(
        `/api/projects/${projectId}/export/csv`,
      ),
    sql: (
      projectId: string,
      query: { dialect?: Dialect; withData?: boolean; dropIfExists?: boolean } = {},
    ) =>
      this.request<{ projectId: string; dialect: string; sql: string }>(
        `/api/projects/${projectId}/export/sql`,
        { query: query as Record<string, string | number | boolean | undefined> },
      ),
    sqlStreamUrl: (
      projectId: string,
      query: { dialect?: Dialect; withData?: boolean; dropIfExists?: boolean; download?: boolean } = {},
    ) =>
      this.buildUrl(`/api/projects/${projectId}/export/sql`, {
        ...query,
        stream: true,
      }),
    csvStreamUrl: (
      projectId: string,
      query: { tableId?: string; download?: boolean } = {},
    ) =>
      this.buildUrl(`/api/projects/${projectId}/export/csv`, {
        ...query,
        stream: true,
      }),
  };

  // ---------- BACKUP ----------
  backup = {
    export: (projectId: string) =>
      this.request<unknown>(`/api/projects/${projectId}/backup`),
    downloadUrl: (projectId: string) =>
      this.buildUrl(`/api/projects/${projectId}/backup`, { download: true }),
    restore: (payload: unknown, newName?: string) =>
      this.request<{ projectId: string; name: string; tableCount: number }>(
        `/api/projects/restore`,
        { method: "POST", body: { payload, newName } },
      ),
  };

  // ---------- SNAPSHOTS ----------
  snapshots = {
    list: (projectId: string) =>
      this.request<Snapshot[]>(`/api/projects/${projectId}/snapshots`),
    create: (projectId: string, name: string) =>
      this.request<Snapshot>(`/api/projects/${projectId}/snapshots`, {
        method: "POST",
        body: { name },
      }),
    delete: (projectId: string, snapshotId: string) =>
      this.request<null>(`/api/projects/${projectId}/snapshots/${snapshotId}`, {
        method: "DELETE",
      }),
    restore: (projectId: string, snapshotId: string, newName?: string) =>
      this.request<{ projectId: string; name: string }>(
        `/api/projects/${projectId}/snapshots/${snapshotId}/restore`,
        { method: "POST", body: { newName } },
      ),
    diff: (
      projectId: string,
      snapshotId: string,
      options: { compareTo?: string | "current"; dialect?: Dialect } = {},
    ) =>
      this.request<SnapshotDiffResult>(
        `/api/projects/${projectId}/snapshots/${snapshotId}/diff`,
        {
          query: {
            compareTo: options.compareTo ?? "current",
            dialect: options.dialect ?? "sqlite",
          },
        },
      ),
  };

  // ---------- TEMPLATES ----------
  templates = {
    list: () => this.request<TemplateInfo[]>("/api/templates"),
    create: (template: string, name: string) =>
      this.request<{ projectId: string; name: string }>(
        `/api/templates/projects/from-template`,
        { method: "POST", body: { template, name } },
      ),
  };

  // ---------- USER TEMPLATES ----------
  userTemplates = {
    list: () => this.request<UserTemplate[]>("/api/user-templates"),
    create: (
      input:
        | {
            name: string;
            description?: string | null;
            schema: UserTemplateSchema;
          }
        | {
            name: string;
            description?: string | null;
            sourceProjectId: string;
            sourceTableId: string;
          },
    ) =>
      this.request<UserTemplate>("/api/user-templates", {
        method: "POST",
        body: input,
      }),
    delete: (templateId: string) =>
      this.request<null>(`/api/user-templates/${templateId}`, {
        method: "DELETE",
      }),
    applyToProject: (projectId: string, templateId: string, name: string) =>
      this.request<{ tableId: string; name: string }>(
        `/api/projects/${projectId}/tables/from-user-template/${templateId}`,
        { method: "POST", body: { name } },
      ),
  };

  // ---------- AUDIT ----------
  audit = {
    list: async (
      query: {
        limit?: number;
        offset?: number;
        projectId?: string;
        resource?: string;
        action?: string;
      } = {},
    ): Promise<{ data: AuditEntry[]; meta: ListMeta }> => {
      const json = await this.request<{ data: AuditEntry[]; meta: ListMeta }>("/api/audit", {
        query: query as Record<string, string | number | boolean | undefined>,
        raw: true,
      });
      return json as unknown as { data: AuditEntry[]; meta: ListMeta };
    },
    stats: (query: { windowDays?: number; topN?: number } = {}) =>
      this.request<AuditStats>("/api/audit/stats", {
        query: query as Record<string, string | number | boolean | undefined>,
      }),
  };

  // ---------- META ----------
  meta = {
    types: (dialect: Dialect = "sqlite") =>
      this.request<Array<{ canonical: string; sqlType: string }>>(`/api/meta/types`, {
        query: { dialect },
      }),
    relationActions: () => this.request<string[]>("/api/meta/relation-actions"),
  };

  // ---------- DOCS ----------
  docs = {
    openapiUrl: (download = false) =>
      this.buildUrl("/api/docs/openapi.json", download ? { download: true } : undefined),
    postmanUrl: (download = false) =>
      this.buildUrl("/api/docs/postman.json", download ? { download: true } : undefined),
    swaggerUrl: () => this.buildUrl("/api/docs"),
    fetchOpenapi: async (): Promise<unknown> => {
      const url = this.buildUrl("/api/docs/openapi.json");
      const res = await this.fetchImpl(url);
      if (!res.ok) {
        throw new ApiClientError(res.statusText, res.status);
      }
      return res.json();
    },
    fetchPostman: async (): Promise<unknown> => {
      const url = this.buildUrl("/api/docs/postman.json");
      const res = await this.fetchImpl(url);
      if (!res.ok) {
        throw new ApiClientError(res.statusText, res.status);
      }
      return res.json();
    },
  };
}
