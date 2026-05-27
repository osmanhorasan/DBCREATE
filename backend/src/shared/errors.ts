import { statusCodeToErrorCode, ErrorCodeType } from "./errorCodes";

export class ApiError extends Error {
  statusCode: number;
  code: ErrorCodeType;

  constructor(statusCode: number, message: string, code?: ErrorCodeType) {
    super(message);
    this.statusCode = statusCode;
    this.code = code ?? statusCodeToErrorCode(statusCode);
    this.name = "ApiError";
  }
}
