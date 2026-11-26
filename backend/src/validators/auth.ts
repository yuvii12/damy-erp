import { z } from "zod";

export const registerSchema = z.object({
  organizationName: z.string().min(2).max(200),
  fullName: z.string().min(2).max(150),
  email: z.string().email(),
  password: z.string().min(8, "Password must be at least 8 characters"),
  currency: z.string().min(3).max(10).optional(),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const forgotPasswordSchema = z.object({
  email: z.string().email(),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(10),
  password: z.string().min(8),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8),
});
