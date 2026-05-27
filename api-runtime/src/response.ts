export const ok = <T>(data: T) => ({ ok: true as const, data });

export const fail = (error: string, code?: string, details?: unknown) => ({
  ok: false as const,
  error,
  ...(code ? { code } : {}),
  ...(details !== undefined ? { details } : {}),
});
