import { RUNTIME_BASE_URL } from "./config";
import { clearAuthState, getAuthState } from "./auth";
import { toast } from "./toast";

const currentSlugFromLocation = (): string | null => {
  if (typeof window === "undefined") return null;
  const match = window.location.pathname.match(/^\/a\/([^/]+)/);
  return match?.[1] ?? null;
};

export type LoginResponse = {
  accessToken: string;
  refreshToken: string;
  tokenType: "Bearer";
  expiresIn: number;
  user: { id: string; email: string };
};

export type ListResponse<T = Record<string, unknown>> = {
  data: T[];
  meta: {
    total: number;
    limit: number;
    offset: number;
    hasNext: boolean;
  };
};

const buildHeaders = (slug: string, extra?: Record<string, string>) => {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    ...extra,
  };
  const auth = getAuthState(slug);
  if (auth) {
    headers.authorization = `Bearer ${auth.token}`;
  }
  return headers;
};

const notifyAuthFailure = (status: number, message: string) => {
  if (status === 401) {
    const slug = currentSlugFromLocation();
    if (slug) clearAuthState(slug);
    toast.warning(
      "Oturum gerekli",
      "Yeniden giris yapmaniz gerekiyor.",
    );
    return;
  }
  if (status === 403) {
    toast.error(
      "Islem yapmaya yetkiniz yok",
      "Bu kaynakta bu islemi yapma izniniz bulunmuyor.",
    );
    return;
  }
  if (status >= 500) {
    toast.error("Sunucu hatasi", message);
    return;
  }
  if (status >= 400 && status !== 404) {
    toast.error("Istek basarisiz", message);
  }
};

const handle = async <T>(
  res: Response,
  opts?: { silent?: boolean },
): Promise<T> => {
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    let message = res.statusText;
    try {
      const parsed = JSON.parse(text) as { error?: string };
      if (parsed.error) message = parsed.error;
    } catch {
      if (text) message = text;
    }
    if (!opts?.silent) notifyAuthFailure(res.status, message);
    throw new RuntimeError(message, res.status);
  }
  const body = (await res.json()) as { ok: boolean; data: T };
  return body.data;
};

export class RuntimeError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export const login = async (
  slug: string,
  email: string,
  password: string,
): Promise<LoginResponse> => {
  const res = await fetch(
    `${RUNTIME_BASE_URL}/p/${encodeURIComponent(slug)}/auth/login`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    },
  );
  return handle<LoginResponse>(res, { silent: true });
};

export const listRows = async <T = Record<string, unknown>>(
  slug: string,
  tableName: string,
  params: { limit?: number; offset?: number; sort?: string } = {},
): Promise<ListResponse<T>> => {
  const search = new URLSearchParams();
  if (params.limit !== undefined) search.set("limit", String(params.limit));
  if (params.offset !== undefined) search.set("offset", String(params.offset));
  if (params.sort) search.set("sort", params.sort);
  const qs = search.toString();
  const url = `${RUNTIME_BASE_URL}/p/${encodeURIComponent(slug)}/${encodeURIComponent(tableName)}${qs ? `?${qs}` : ""}`;
  const res = await fetch(url, { headers: buildHeaders(slug) });
  return handle<ListResponse<T>>(res);
};

export const getRow = async <T = Record<string, unknown>>(
  slug: string,
  tableName: string,
  rowId: string,
): Promise<T> => {
  const res = await fetch(
    `${RUNTIME_BASE_URL}/p/${encodeURIComponent(slug)}/${encodeURIComponent(tableName)}/${encodeURIComponent(rowId)}`,
    { headers: buildHeaders(slug) },
  );
  return handle<T>(res);
};

export const createRow = async <T = Record<string, unknown>>(
  slug: string,
  tableName: string,
  data: Record<string, unknown>,
): Promise<T> => {
  const res = await fetch(
    `${RUNTIME_BASE_URL}/p/${encodeURIComponent(slug)}/${encodeURIComponent(tableName)}`,
    {
      method: "POST",
      headers: buildHeaders(slug),
      body: JSON.stringify(data),
    },
  );
  return handle<T>(res);
};

export const updateRow = async <T = Record<string, unknown>>(
  slug: string,
  tableName: string,
  rowId: string,
  data: Record<string, unknown>,
): Promise<T> => {
  const res = await fetch(
    `${RUNTIME_BASE_URL}/p/${encodeURIComponent(slug)}/${encodeURIComponent(tableName)}/${encodeURIComponent(rowId)}`,
    {
      method: "PATCH",
      headers: buildHeaders(slug),
      body: JSON.stringify(data),
    },
  );
  return handle<T>(res);
};

export const deleteRow = async (
  slug: string,
  tableName: string,
  rowId: string,
): Promise<void> => {
  const res = await fetch(
    `${RUNTIME_BASE_URL}/p/${encodeURIComponent(slug)}/${encodeURIComponent(tableName)}/${encodeURIComponent(rowId)}`,
    {
      method: "DELETE",
      headers: buildHeaders(slug),
    },
  );
  if (!res.ok && res.status !== 204) {
    const text = await res.text().catch(() => "");
    let message = text || res.statusText;
    try {
      const parsed = JSON.parse(text) as { error?: string };
      if (parsed.error) message = parsed.error;
    } catch {
      // text already populated
    }
    notifyAuthFailure(res.status, message);
    throw new RuntimeError(message, res.status);
  }
};

export type FileRecord = {
  id: string;
  projectId: string;
  originalName: string;
  mime: string;
  size: number;
  createdAt: string;
  url: string;
};

const authHeaders = (slug: string): Record<string, string> => {
  const headers: Record<string, string> = {};
  const auth = getAuthState(slug);
  if (auth) headers.authorization = `Bearer ${auth.token}`;
  return headers;
};

export const uploadFile = async (slug: string, file: File): Promise<FileRecord> => {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(
    `${RUNTIME_BASE_URL}/p/${encodeURIComponent(slug)}/files`,
    { method: "POST", headers: authHeaders(slug), body: form },
  );
  return handle<FileRecord>(res);
};

export const fetchFileBlob = async (slug: string, fileId: string): Promise<Blob> => {
  const res = await fetch(
    `${RUNTIME_BASE_URL}/p/${encodeURIComponent(slug)}/files/${encodeURIComponent(fileId)}`,
    { headers: authHeaders(slug) },
  );
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    let message = res.statusText;
    try {
      const parsed = JSON.parse(text) as { error?: string };
      if (parsed.error) message = parsed.error;
    } catch {
      if (text) message = text;
    }
    notifyAuthFailure(res.status, message);
    throw new RuntimeError(message, res.status);
  }
  return res.blob();
};
