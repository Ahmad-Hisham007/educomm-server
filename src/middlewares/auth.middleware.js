import { ObjectId } from "mongodb";
import { getDB } from "../config/db.js";
import { AppError } from "./error.middleware.js";
import { ACCESS_COOKIE, verifyAccessToken } from "../utils/jwt.js";

// Step 1: read access_token cookie and verify it.
export function verifyJWT(req, res, next) {
  const token = req.cookies?.[ACCESS_COOKIE];
  if (!token) {
    return next(new AppError(401, "Not authenticated"));
  }

  try {
    const payload = verifyAccessToken(token);
    req.user = { id: payload.sub, role: payload.role };
    return next();
  } catch (err) {
    if (err?.name === "TokenExpiredError") {
      return next(new AppError(401, "Access token expired"));
    }
    return next(new AppError(401, "Invalid access token"));
  }
}

// Step 2: load the user from DB and block requests from blocked accounts.
// Re-reading the user means admin role/status changes take effect immediately.
export async function requireActiveUser(req, res, next) {
  try {
    if (!ObjectId.isValid(req.user?.id)) {
      return next(new AppError(401, "Not authenticated"));
    }

    const db = getDB();
    const user = await db
      .collection("users")
      .findOne({ _id: new ObjectId(req.user.id) });

    if (!user) {
      return next(new AppError(401, "Account no longer exists"));
    }
    if (user.status === "blocked") {
      return next(new AppError(403, "Your account has been blocked"));
    }

    req.currentUser = user;
    return next();
  } catch (err) {
    return next(err);
  }
}

// Step 3: allow only the given roles, e.g. verifyRole("instructor") or
// verifyRole(["admin", "instructor"]).
export function verifyRole(...allowed) {
  const roles = allowed.flat();
  return (req, res, next) => {
    const role = req.currentUser?.role || req.user?.role;
    if (!roles.includes(role)) {
      return next(new AppError(403, "Forbidden: insufficient permissions"));
    }
    return next();
  };
}

// Convenience chain for protected routes.
export const protect = [verifyJWT, requireActiveUser];
