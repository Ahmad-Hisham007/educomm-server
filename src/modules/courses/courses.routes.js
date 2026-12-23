import { Router } from "express";
import { protect, verifyRole } from "../../middlewares/auth.middleware.js";
import { validate } from "../../middlewares/validate.middleware.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import {
  createCourseBody,
  updateCourseBody,
  listCoursesQuery,
  slugOrIdParam,
  courseIdParam,
} from "../../schemas/course.schema.js";
import * as controller from "./courses.controller.js";

const router = Router();

// Static path must be registered before "/:slugOrId".
router.get(
  "/instructor/my-courses",
  protect,
  verifyRole("instructor"),
  asyncHandler(controller.myCourses),
);

router.get(
  "/",
  validate({ query: listCoursesQuery }),
  asyncHandler(controller.listCourses),
);

router.post(
  "/",
  protect,
  verifyRole("instructor"),
  validate({ body: createCourseBody }),
  asyncHandler(controller.createCourse),
);

router.get(
  "/:slugOrId",
  validate({ params: slugOrIdParam }),
  asyncHandler(controller.getCourse),
);

router.put(
  "/:id",
  protect,
  verifyRole("instructor", "admin"),
  validate({ params: courseIdParam, body: updateCourseBody }),
  asyncHandler(controller.updateCourse),
);

router.delete(
  "/:id",
  protect,
  verifyRole("instructor", "admin"),
  validate({ params: courseIdParam }),
  asyncHandler(controller.deleteCourse),
);

export default router;
