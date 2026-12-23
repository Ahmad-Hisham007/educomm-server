import { z } from "zod";
import { usernameSchema } from "./auth.schema.js";

export const roleEnum = z.enum(["student", "instructor", "admin"]);
export const statusEnum = z.enum(["active", "blocked"]);
export const authProviderEnum = z.enum(["local", "google"]);

export { usernameSchema };

export const usernameParam = z.object({
  username: usernameSchema,
});

export const listInstructorsQuery = z.object({
  search: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

const phoneSchema = z
  .string()
  .trim()
  .regex(/^[+\d][\d\s-]{6,19}$/, "Invalid phone number");

export const updateProfileBody = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    phone: phoneSchema.or(z.literal("")).optional(),
    photoURL: z.string().trim().url("Invalid photoURL").or(z.literal("")).optional(),
    bio: z.string().trim().max(500).or(z.literal("")).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required",
  });

// Documentation only: what the API returns for a user (never passwordHash).
export const safeUserShape = {
  id: "string",
  name: "string",
  username: "string",
  email: "string",
  authProvider: "local | google",
  photoURL: "string | null",
  phone: "string | null",
  bio: "string | null",
  role: "student | instructor | admin",
  status: "active | blocked",
  createdAt: "Date",
  updatedAt: "Date",
};
