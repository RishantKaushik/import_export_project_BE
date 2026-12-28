import { z } from "zod";

export const usernameSchema = z
  .string()
  .trim()
  .min(3)
  .max(50)
  .regex(
    /^[a-zA-Z0-9_.-]+$/,
    "Username contains invalid characters"
  );

// bcrypt only looks at the first 72 bytes of a password.
export const passwordSchema = z
  .string()
  .min(8, "Password must have at least 8 characters")
  .refine(
    (value) => Buffer.byteLength(value) <= 72,
    "Password must have at most 72 characters"
  );
