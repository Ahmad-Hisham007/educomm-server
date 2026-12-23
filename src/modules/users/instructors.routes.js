import { Router } from "express";
import { validate } from "../../middlewares/validate.middleware.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import {
  listInstructorsQuery,
  usernameParam,
} from "../../schemas/user.schema.js";
import * as controller from "./instructors.controller.js";

const router = Router();

router.get(
  "/",
  validate({ query: listInstructorsQuery }),
  asyncHandler(controller.listInstructors),
);

router.get(
  "/:username",
  validate({ params: usernameParam }),
  asyncHandler(controller.getInstructorByUsername),
);

export default router;
