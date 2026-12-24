import { connectDB } from "../config/db.js";

// Runs before every route. Locally the server connected at boot, so this is an
// instant no-op. On Vercel, the first request of a cold instance connects and
// later requests reuse the cached connection.
export async function ensureDB(req, res, next) {
  try {
    await connectDB();
    next();
  } catch (error) {
    console.error("Database connection failed:", error.message);
    res.status(500).json({ ok: false, message: "Database connection failed" });
  }
}
