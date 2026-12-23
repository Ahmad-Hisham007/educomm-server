import crypto from "node:crypto";
import jwt from "jsonwebtoken";

export const ACCESS_COOKIE = "access_token";
export const REFRESH_COOKIE = "refresh_token";

const isProd = () => process.env.NODE_ENV === "production";

function accessSecret() {
  const secret = process.env.JWT_ACCESS_SECRET;
  if (!secret) throw new Error("JWT_ACCESS_SECRET is missing in .env");
  return secret;
}

function refreshSecret() {
  const secret = process.env.JWT_REFRESH_SECRET;
  if (!secret) throw new Error("JWT_REFRESH_SECRET is missing in .env");
  return secret;
}

function accessMaxAgeMs() {
  // Keep cookie lifetime matching token expiry (default 15 minutes).
  return 15 * 60 * 1000;
}

function refreshMaxAgeMs() {
  // Default 7 days.
  return 7 * 24 * 60 * 60 * 1000;
}

export function signAccessToken(user) {
  return jwt.sign(
    { sub: String(user._id), role: user.role, type: "access" },
    accessSecret(),
    { expiresIn: process.env.JWT_ACCESS_EXPIRES || "15m" },
  );
}

export function signRefreshToken(user, jti) {
  return jwt.sign(
    { sub: String(user._id), jti, type: "refresh" },
    refreshSecret(),
    { expiresIn: process.env.JWT_REFRESH_EXPIRES || "7d" },
  );
}

export function verifyAccessToken(token) {
  return jwt.verify(token, accessSecret());
}

export function verifyRefreshToken(token) {
  return jwt.verify(token, refreshSecret());
}

// Refresh tokens are stored as SHA-256 hashes, never plaintext.
export function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function accessCookieOptions() {
  return {
    httpOnly: true,
    secure: isProd(),
    sameSite: "lax",
    path: "/",
    maxAge: accessMaxAgeMs(),
  };
}

export function refreshCookieOptions() {
  return {
    httpOnly: true,
    secure: isProd(),
    sameSite: "lax",
    path: "/",
    maxAge: refreshMaxAgeMs(),
  };
}

export function clearCookieOptions() {
  return {
    httpOnly: true,
    secure: isProd(),
    sameSite: "lax",
    path: "/",
  };
}

// Signs both tokens, stores the refresh token hash in DB, and sets cookies.
// Tokens are never returned in JSON bodies.
export async function createSession(db, res, user) {
  const jti = crypto.randomUUID();
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user, jti);

  await db.collection("refreshTokens").insertOne({
    tokenHash: hashToken(refreshToken),
    userId: user._id,
    jti,
    createdAt: new Date(),
    expiresAt: new Date(Date.now() + refreshMaxAgeMs()),
    revokedAt: null,
  });

  res.cookie(ACCESS_COOKIE, accessToken, accessCookieOptions());
  res.cookie(REFRESH_COOKIE, refreshToken, refreshCookieOptions());
}

export function clearAuthCookies(res) {
  // Empty value + Max-Age=0 tells the browser to drop both cookies.
  const options = { ...clearCookieOptions(), maxAge: 0 };
  res.cookie(ACCESS_COOKIE, "", options);
  res.cookie(REFRESH_COOKIE, "", options);
}
