import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import path from "node:path";
import { getDB } from "./config/db.js";
import { noStore, notFoundHandler, errorHandler } from "./middlewares/error.middleware.js";
import { ensureDB } from "./middlewares/db.middleware.js";
import { requestLogger } from "./middlewares/logger.middleware.js";
import authRoutes from "./modules/auth/auth.routes.js";
import usersRoutes from "./modules/users/users.routes.js";
import instructorsRoutes from "./modules/users/instructors.routes.js";
import coursesRoutes from "./modules/courses/courses.routes.js";
import enrollmentsRoutes from "./modules/enrollments/enrollments.routes.js";
import paymentsRoutes from "./modules/payments/payments.routes.js";
import adminRoutes from "./modules/admin/admin.routes.js";

const app = express();

// Request logs: method, path, status, duration (no cookies/body).
app.use(requestLogger);

// Trust proxy for Vercel HTTPS cookies
app.set("trust proxy", 1);

// CORS (exact origin + credentials for HttpOnly cookies)
app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:3000",
    credentials: true,
  }),
);

// Static files (favicon.ico). On Vercel, public/ is served by the CDN too.
app.use(express.static(path.join(import.meta.dirname, "..", "public")));

app.use(express.json());
app.use(cookieParser());

// Ensures MongoDB is connected (needed on Vercel serverless cold starts).
app.use(ensureDB);

// Health check + DB working test route
app.get("/api/health", async (req, res) => {
  try {
    const db = getDB();
    await db.command({ ping: 1 });
    res.status(200).json({
      ok: true,
      message: "Educomm server & MongoDB are running!",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    res.status(500).json({
      ok: false,
      message: "Database check failed",
      error: error.message,
    });
  }
});

// Private routes: never cached
app.use("/api/auth", noStore, authRoutes);
app.use("/api/users", noStore, usersRoutes);
app.use("/api/instructors", noStore, instructorsRoutes);
app.use("/api/courses", noStore, coursesRoutes);
app.use("/api/enrollments", noStore, enrollmentsRoutes);
app.use("/api/payments", noStore, paymentsRoutes);

app.use("/api/admin", noStore, adminRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
