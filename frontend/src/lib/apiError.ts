import { ApiClientError } from "@dbcreate/client";
import type { MessageKey } from "@/i18n/messages";
import { toast } from "sonner";

const ERROR_CODE_MAP: Record<string, MessageKey> = {
  ERR_VALIDATION: "errorCode.ERR_VALIDATION",
  ERR_NOT_FOUND: "errorCode.ERR_NOT_FOUND",
  ERR_CONFLICT: "errorCode.ERR_CONFLICT",
  ERR_UNAUTHORIZED: "errorCode.ERR_UNAUTHORIZED",
  ERR_FORBIDDEN: "errorCode.ERR_FORBIDDEN",
  ERR_RATE_LIMIT: "errorCode.ERR_RATE_LIMIT",
  ERR_INTERNAL: "errorCode.ERR_INTERNAL",
  ERR_TOKEN_EXPIRED: "errorCode.ERR_TOKEN_EXPIRED",
  ERR_UNSUPPORTED: "errorCode.ERR_UNSUPPORTED",
};

const FALLBACK_KEY: MessageKey = "errorCode.fallback";

export function getApiErrorMessage(err: unknown, t: (key: MessageKey) => string): string {
  if (err instanceof ApiClientError && err.code && ERROR_CODE_MAP[err.code]) {
    return t(ERROR_CODE_MAP[err.code]);
  }
  if (err instanceof Error) return err.message;
  return t(FALLBACK_KEY);
}

export function toastApiError(err: unknown, t: (key: MessageKey) => string): void {
  toast.error(getApiErrorMessage(err, t));
}
