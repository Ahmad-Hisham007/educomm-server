import { Router } from "express";
import { protect, verifyRole } from "../../middlewares/auth.middleware.js";
import { validate } from "../../middlewares/validate.middleware.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import {
  adminUserIdParam,
  adminCourseIdParam,
  updateUserRoleBody,
  updateUserStatusBody,
  updateCourseStatusBody,
  listAdminUsersQuery,
  listAdminCoursesQuery,
  listAdminPaymentsQuery,
} from "../../schemas/admin.schema.js";
import * as controller from "./admin.controller.js";

const router = Router();

// Every admin route goes through: verifyJWT -> isBlocked check -> admin role.
router.use(protect, verifyRole("admin"));

router.get(
  "/users",
  validate({ query: listAdminUsersQuery }),
  asyncHandler(controller.listUsers),
);

router.patch(
  "/users/:id/role",
  validate({ params: adminUserIdParam, body: updateUserRoleBody }),
  asyncHandler(controller.updateUserRole),
);

router.patch(
  "/users/:id/status",
  validate({ params: adminUserIdParam, body: updateUserStatusBody }),
  asyncHandler(controller.updateUserStatus),
);

router.get(
  "/courses",
  validate({ query: listAdminCoursesQuery }),
  asyncHandler(controller.listCourses),
);

router.patch(
  "/courses/:id/status",
  validate({ params: adminCourseIdParam, body: updateCourseStatusBody }),
  asyncHandler(controller.updateCourseStatus),
);

router.get(
  "/payments",
  validate({ query: listAdminPaymentsQuery }),
  asyncHandler(controller.listPayments),
);

router.get("/reports", asyncHandler(controller.reports));

export default router;
