import { Router } from "express";
import { protect, verifyRole } from "../../middlewares/auth.middleware.js";
import { validate } from "../../middlewares/validate.middleware.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import {
  createIntentBody,
  confirmPaymentBody,
} from "../../schemas/payment.schema.js";
import * as controller from "./payments.controller.js";

const router = Router();

router.post(
  "/create-intent",
  protect,
  verifyRole("student"),
  validate({ body: createIntentBody }),
  asyncHandler(controller.createIntent),
);

router.post(
  "/confirm",
  protect,
  verifyRole("student"),
  validate({ body: confirmPaymentBody }),
  asyncHandler(controller.confirmPayment),
);

router.get(
  "/history",
  protect,
  verifyRole("student"),
  asyncHandler(controller.history),
);

router.get(
  "/revenue",
  protect,
  verifyRole("instructor"),
  asyncHandler(controller.revenue),
);

export default router;
