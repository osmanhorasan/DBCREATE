export const ok = <T>(data: T) => ({ ok: true as const, data });
export const fail = (error: string, details?: unknown) => ({
  ok: false as const,
  error,
  details,
});
