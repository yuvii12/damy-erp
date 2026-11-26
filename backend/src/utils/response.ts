import { Response } from "express";

export function ok<T>(res: Response, data: T, message = "Operation successful", status = 200, meta?: Record<string, unknown>) {
  return res.status(status).json({ success: true, data, message, ...(meta ? { meta } : {}) });
}

export class ApiException extends Error {
  status: number;
  code: string;
  details?: unknown;
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const Errors = {
  validation: (message: string, details?: unknown) => new ApiException(422, "VALIDATION_ERROR", message, details),
  unauthorized: (message = "Authentication required") => new ApiException(401, "UNAUTHORIZED", message),
  forbidden: (message = "You do not have permission to perform this action") => new ApiException(403, "FORBIDDEN", message),
  notFound: (message = "Resource not found") => new ApiException(404, "NOT_FOUND", message),
  conflict: (message: string) => new ApiException(409, "CONFLICT", message),
  businessRule: (message: string) => new ApiException(400, "BUSINESS_RULE_VIOLATION", message),
  rateLimited: (message = "Too many requests") => new ApiException(429, "RATE_LIMITED", message),
  internal: (message = "Internal server error") => new ApiException(500, "INTERNAL_ERROR", message),
};
