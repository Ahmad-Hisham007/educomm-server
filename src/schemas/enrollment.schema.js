import { z } from "zod";

export const objectIdString = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, "Invalid id");

export const progressBody = z.object({
  progress: z.coerce.number().int().min(0).max(100),
});

export const idParam = z.object({
  id: objectIdString,
});

export const createEnrollmentBody = z.object({
  courseId: objectIdString,
});
