import { z } from "zod";
import { objectIdString } from "./enrollment.schema.js";

export const paymentStatusEnum = z.enum(["pending", "completed", "failed"]);

export const createIntentBody = z.object({
  enrollmentId: objectIdString,
});

export const confirmPaymentBody = z.object({
  enrollmentId: objectIdString,
  transactionId: z.string().trim().min(1).max(200),
});
