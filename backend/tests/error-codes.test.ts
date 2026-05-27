import { describe, it, expect } from "vitest";
import { ErrorCode, statusCodeToErrorCode } from "../src/shared/errorCodes";
import { ApiError } from "../src/shared/errors";
import { fail, ok } from "../src/shared/response";

describe("ErrorCode constants", () => {
  it("defines all standard error codes", () => {
    expect(ErrorCode.VALIDATION).toBe("ERR_VALIDATION");
    expect(ErrorCode.NOT_FOUND).toBe("ERR_NOT_FOUND");
    expect(ErrorCode.CONFLICT).toBe("ERR_CONFLICT");
    expect(ErrorCode.UNAUTHORIZED).toBe("ERR_UNAUTHORIZED");
    expect(ErrorCode.FORBIDDEN).toBe("ERR_FORBIDDEN");
    expect(ErrorCode.RATE_LIMIT).toBe("ERR_RATE_LIMIT");
    expect(ErrorCode.INTERNAL).toBe("ERR_INTERNAL");
    expect(ErrorCode.TOKEN_EXPIRED).toBe("ERR_TOKEN_EXPIRED");
    expect(ErrorCode.UNSUPPORTED).toBe("ERR_UNSUPPORTED");
  });
});

describe("statusCodeToErrorCode", () => {
  it("maps 400 to VALIDATION", () => {
    expect(statusCodeToErrorCode(400)).toBe(ErrorCode.VALIDATION);
  });
  it("maps 401 to UNAUTHORIZED", () => {
    expect(statusCodeToErrorCode(401)).toBe(ErrorCode.UNAUTHORIZED);
  });
  it("maps 403 to FORBIDDEN", () => {
    expect(statusCodeToErrorCode(403)).toBe(ErrorCode.FORBIDDEN);
  });
  it("maps 404 to NOT_FOUND", () => {
    expect(statusCodeToErrorCode(404)).toBe(ErrorCode.NOT_FOUND);
  });
  it("maps 409 to CONFLICT", () => {
    expect(statusCodeToErrorCode(409)).toBe(ErrorCode.CONFLICT);
  });
  it("maps 429 to RATE_LIMIT", () => {
    expect(statusCodeToErrorCode(429)).toBe(ErrorCode.RATE_LIMIT);
  });
  it("maps other status to INTERNAL", () => {
    expect(statusCodeToErrorCode(200)).toBe(ErrorCode.INTERNAL);
    expect(statusCodeToErrorCode(503)).toBe(ErrorCode.INTERNAL);
  });
});

describe("ApiError", () => {
  it("includes auto-mapped error code from status", () => {
    const err = new ApiError(404, "Bulunamadi");
    expect(err.code).toBe(ErrorCode.NOT_FOUND);
  });

  it("accepts explicit error code override", () => {
    const err = new ApiError(400, "Hata", ErrorCode.CONFLICT);
    expect(err.code).toBe(ErrorCode.CONFLICT);
  });

  it("has correct statusCode and message", () => {
    const err = new ApiError(401, "Yetkisiz");
    expect(err.statusCode).toBe(401);
    expect(err.message).toBe("Yetkisiz");
    expect(err.name).toBe("ApiError");
  });
});

describe("fail() with error codes", () => {
  it("returns error without code when not provided", () => {
    const result = fail("Hata mesaji");
    expect(result.ok).toBe(false);
    expect(result.error).toBe("Hata mesaji");
    expect(result.code).toBeUndefined();
  });

  it("returns error with code when provided", () => {
    const result = fail("Bulunamadi", ErrorCode.NOT_FOUND);
    expect(result.ok).toBe(false);
    expect(result.error).toBe("Bulunamadi");
    expect(result.code).toBe(ErrorCode.NOT_FOUND);
  });

  it("returns error with code and details", () => {
    const result = fail("Validation", ErrorCode.VALIDATION, { field: "email" });
    expect(result.code).toBe(ErrorCode.VALIDATION);
    expect(result.details).toEqual({ field: "email" });
  });
});

describe("ok()", () => {
  it("returns ok response with data", () => {
    const result = ok({ id: "123" });
    expect(result.ok).toBe(true);
    expect(result.data).toEqual({ id: "123" });
  });
});
