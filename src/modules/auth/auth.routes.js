import { Router } from "express";
import { validate } from "../../middlewares/validate.middleware.js";
import { protect } from "../../middlewares/auth.middleware.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import {
  registerBody,
  loginBody,
  firebaseGoogleBody,
  demoLoginBody,
} from "../../schemas/auth.schema.js";
import * as controller from "./auth.controller.js";

const router = Router();

router.post(
  "/register",
  validate({ body: registerBody }),
  asyncHandler(controller.register),
);

router.post(
  "/login",
  validate({ body: loginBody }),
  asyncHandler(controller.login),
);

router.post(
  "/demo-login",
  validate({ body: demoLoginBody }),
  asyncHandler(controller.demoLogin),
);

router.post(
  "/firebase-google",
  validate({ body: firebaseGoogleBody }),
  asyncHandler(controller.firebaseGoogle),
);

router.post("/refresh", asyncHandler(controller.refresh));
router.post("/logout", asyncHandler(controller.logout));
router.get("/me", protect, asyncHandler(controller.me));

export default router;
