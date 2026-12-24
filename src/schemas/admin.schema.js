import { z } from "zod";
import { objectIdString, courseStatusEnum } from "./course.schema.js";
import { roleEnum, statusEnum } from "./user.schema.js";
import { paymentStatusEnum } from "./payment.schema.js";

// Route params use the same ObjectId check as courses.
export const adminUserIdParam = z.object({ id: objectIdString });
export const adminCourseIdParam = z.object({ id: objectIdString });

export const updateUserRoleBody = z.object({ role: roleEnum });
export const updateUserStatusBody = z.object({ status: statusEnum });

// Admins only make review decisions: approve (published) or reject.
export const updateCourseStatusBody = z.object({
  status: z.enum(["published", "rejected"]),
});

export const listAdminUsersQuery = z.object({
  search: z.string().trim().optional(),
  role: roleEnum.optional(),
  status: statusEnum.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const listAdminCoursesQuery = z.object({
  search: z.string().trim().optional(),
  status: courseStatusEnum.optional(),
  category: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const listAdminPaymentsQuery = z.object({
  status: paymentStatusEnum.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
