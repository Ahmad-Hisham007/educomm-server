import { Router } from "express";
import { protect, verifyRole } from "../../middlewares/auth.middleware.js";
import { validate } from "../../middlewares/validate.middleware.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import {
  createEnrollmentBody,
  progressBody,
  idParam,
} from "../../schemas/enrollment.schema.js";
import * as controller from "./enrollments.controller.js";

const router = Router();

router.post(
  "/",
  protect,
  verifyRole("student"),
  validate({ body: createEnrollmentBody }),
  asyncHandler(controller.createEnrollment),
);

router.get(
  "/my-courses",
  protect,
  verifyRole("student"),
  asyncHandler(controller.myCourses),
);

router.patch(
  "/:id/progress",
  protect,
  verifyRole("student"),
  validate({ params: idParam, body: progressBody }),
  asyncHandler(controller.updateProgress),
);

export default router;
