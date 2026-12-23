import { Router } from "express";
import { protect } from "../../middlewares/auth.middleware.js";
import { validate } from "../../middlewares/validate.middleware.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { updateProfileBody } from "../../schemas/user.schema.js";
import * as controller from "./users.controller.js";

const router = Router();

router.get("/profile", protect, asyncHandler(controller.getProfile));
router.put(
  "/profile",
  protect,
  validate({ body: updateProfileBody }),
  asyncHandler(controller.updateProfile),
);
router.get("/stats", protect, asyncHandler(controller.getStats));

export default router;
