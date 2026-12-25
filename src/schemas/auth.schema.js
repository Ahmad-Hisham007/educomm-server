import { z } from "zod";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(EMAIL_RE, "Invalid email address");

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Username must be at least 3 characters")
  .max(30, "Username must be at most 30 characters")
  .regex(
    /^[a-z0-9]+(-[a-z0-9]+)*$/,
    "Username can only contain lowercase letters, numbers and single hyphens",
  );

export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(72, "Password must be at most 72 characters");

export const registerBody = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  email: emailSchema,
  password: passwordSchema,
  username: usernameSchema.optional(),
});

export const loginBody = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password is required"),
});

export const firebaseGoogleBody = z.object({
  idToken: z.string().min(10, "idToken is required"),
});

// One-click demo login only supports the demo admin and instructor accounts.
export const demoLoginBody = z.object({
  role: z.enum(["admin", "instructor"]),
});
