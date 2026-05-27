export const ErrorCode = {
  VALIDATION: "ERR_VALIDATION",
  NOT_FOUND: "ERR_NOT_FOUND",
  CONFLICT: "ERR_CONFLICT",
  UNAUTHORIZED: "ERR_UNAUTHORIZED",
  FORBIDDEN: "ERR_FORBIDDEN",
  RATE_LIMIT: "ERR_RATE_LIMIT",
  INTERNAL: "ERR_INTERNAL",
  TOKEN_EXPIRED: "ERR_TOKEN_EXPIRED",
  UNSUPPORTED: "ERR_UNSUPPORTED",
} as const;

export type ErrorCodeType = (typeof ErrorCode)[keyof typeof ErrorCode];

export function statusCodeToErrorCode(status: number): ErrorCodeType {
  switch (status) {
    case 400: return ErrorCode.VALIDATION;
    case 401: return ErrorCode.UNAUTHORIZED;
    case 403: return ErrorCode.FORBIDDEN;
    case 404: return ErrorCode.NOT_FOUND;
    case 409: return ErrorCode.CONFLICT;
    case 429: return ErrorCode.RATE_LIMIT;
    default: return ErrorCode.INTERNAL;
  }
}
