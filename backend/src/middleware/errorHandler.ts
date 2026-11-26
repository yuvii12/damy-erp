import { Request, Response, NextFunction } from "express";
import { ApiException } from "../utils/response";

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: unknown, req: Request, res: Response, next: NextFunction) {
  if (err instanceof ApiException) {
    return res.status(err.status).json({
      success: false,
      error: { code: err.code, message: err.message, details: err.details },
    });
  }
  // Postgres errors: never leak internals to the client.
  console.error("Unhandled error:", err);
  const anyErr = err as any;
  if (anyErr?.code === "23505") {
    return res.status(409).json({
      success: false,
      error: { code: "DUPLICATE_ENTRY", message: "A record with this value already exists." },
    });
  }
  if (anyErr?.code === "23503") {
    return res.status(409).json({
      success: false,
      error: { code: "FK_VIOLATION", message: "This action would violate a data relationship (e.g. record still referenced elsewhere)." },
    });
  }
  return res.status(500).json({
    success: false,
    error: { code: "INTERNAL_ERROR", message: "Something went wrong. Please try again." },
  });
}

export function notFoundHandler(_req: Request, res: Response) {
  res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Route not found" } });
}
