import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { getDB } from "./config/db.js";

const app = express();

// Trust proxy for Vercel HTTPS cookies
app.set("trust proxy", 1);

// CORS (exact origin + credentials for HttpOnly cookies)
app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:3000",
    credentials: true,
  }),
);

app.use(express.json());
app.use(cookieParser());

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

export default app;
