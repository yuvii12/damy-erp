import { Request } from "express";

export interface AuthUser {
  id: string;
  organizationId: string;
  roleId: string;
  roleSlug: string;
  isSuperAdmin: boolean;
  permissions: Set<string>;
  fullName: string;
  email: string;
}

export interface AuthedRequest extends Request {
  user?: AuthUser;
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
  message?: string;
  meta?: Record<string, unknown>;
}

export interface ApiError {
  success: false;
  error: { code: string; message: string; details?: unknown };
}
