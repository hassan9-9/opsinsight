import { z } from "zod";

/**
 * Auth and user contracts shared by the API and the web app.
 * passwordHash is never part of a response schema.
 */

export const userRoleSchema = z.enum(["ADMIN", "VIEWER"]);
export type UserRole = z.infer<typeof userRoleSchema>;

export const loginRequestSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});
export type LoginRequest = z.infer<typeof loginRequestSchema>;

export const userResponseSchema = z
  .object({
    id: z.string().uuid(),
    email: z.string().email(),
    role: userRoleSchema,
    isActive: z.boolean(),
  })
  .strict();
export type UserResponse = z.infer<typeof userResponseSchema>;

export const loginResponseSchema = z.object({
  accessToken: z.string().min(1),
  user: userResponseSchema,
});
export type LoginResponse = z.infer<typeof loginResponseSchema>;

export const createUserRequestSchema = z.object({
  email: z.string().email(),
  role: userRoleSchema,
});
export type CreateUserRequest = z.infer<typeof createUserRequestSchema>;

/** Returned once from create and from password reset. The password is not stored in the clear. */
export const temporaryPasswordResponseSchema = userResponseSchema.extend({
  temporaryPassword: z.string().min(1),
});
export type TemporaryPasswordResponse = z.infer<typeof temporaryPasswordResponseSchema>;
