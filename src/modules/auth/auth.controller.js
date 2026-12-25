import { ObjectId } from "mongodb";
import bcrypt from "bcryptjs";
import { getDB } from "../../config/db.js";
import { verifyFirebaseToken } from "../../config/firebase.js";
import { AppError } from "../../middlewares/error.middleware.js";
import {
  createSession,
  clearAuthCookies,
  hashToken,
  verifyRefreshToken,
  REFRESH_COOKIE,
} from "../../utils/jwt.js";
import { generateUniqueUsername } from "../../utils/slug.js";
import { toSafeUser } from "../../utils/user.js";

const BCRYPT_ROUNDS = 10;

// Demo accounts used by POST /api/auth/demo-login (one-click frontend buttons).
const DEMO_ACCOUNTS = {
  admin: "admin@educomm.test",
  instructor: "ayesha@educomm.test",
};

// Enabled by default outside production; on Vercel set DEMO_LOGIN_ENABLED=true.
function demoLoginEnabled() {
  if (process.env.DEMO_LOGIN_ENABLED === "true") return true;
  if (process.env.DEMO_LOGIN_ENABLED === "false") return false;
  return process.env.NODE_ENV !== "production";
}

// POST /api/auth/register
export async function register(req, res) {
  const { name, email, password, username } = req.validated.body;
  const db = getDB();

  const existing = await db.collection("users").findOne({ email });
  if (existing) {
    throw new AppError(
      409,
      "An account with this email already exists. Please log in instead.",
    );
  }

  if (username) {
    const taken = await db.collection("users").findOne({ username });
    if (taken) throw new AppError(409, "Username is already taken");
  }

  const finalUsername = username || (await generateUniqueUsername(db, name));
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const now = new Date();

  const doc = {
    name,
    username: finalUsername,
    email,
    passwordHash,
    authProvider: "local",
    photoURL: null,
    phone: null,
    bio: null,
    role: "student",
    status: "active",
    createdAt: now,
    updatedAt: now,
  };

  let result;
  try {
    result = await db.collection("users").insertOne(doc);
  } catch (err) {
    // Race on unique email/username: translate to the same friendly 409s.
    if (err?.code === 11000) {
      if (err.keyPattern?.email) {
        throw new AppError(
          409,
          "An account with this email already exists. Please log in instead.",
        );
      }
      if (err.keyPattern?.username) {
        throw new AppError(409, "Username is already taken");
      }
    }
    throw err;
  }

  const user = { _id: result.insertedId, ...doc };
  await createSession(db, res, user);

  res.status(201).json({ success: true, user: toSafeUser(user) });
}

// POST /api/auth/login
export async function login(req, res) {
  const { email, password } = req.validated.body;
  const db = getDB();

  const user = await db.collection("users").findOne({ email });
  if (!user) {
    throw new AppError(401, "Invalid email or password");
  }

  // Google-only accounts have no passwordHash.
  if (!user.passwordHash) {
    throw new AppError(
      403,
      "This account was created with Google. Please use Google login.",
      { code: "USE_GOOGLE_LOGIN" },
    );
  }

  const matches = await bcrypt.compare(password, user.passwordHash);
  if (!matches) {
    throw new AppError(401, "Invalid email or password");
  }

  if (user.status === "blocked") {
    throw new AppError(403, "Your account has been blocked");
  }

  await createSession(db, res, user);
  res.status(200).json({ success: true, user: toSafeUser(user) });
}

// POST /api/auth/demo-login — one-click login for demo admin/instructor buttons.
export async function demoLogin(req, res) {
  if (!demoLoginEnabled()) {
    throw new AppError(403, "Demo login is disabled");
  }

  const { role } = req.validated.body;
  const db = getDB();
  const user = await db
    .collection("users")
    .findOne({ email: DEMO_ACCOUNTS[role] });

  if (!user || user.role !== role) {
    throw new AppError(404, "Demo account not found");
  }
  if (user.status === "blocked") {
    throw new AppError(403, "Your account has been blocked");
  }

  await createSession(db, res, user);
  res.status(200).json({ success: true, user: toSafeUser(user) });
}

// POST /api/auth/firebase-google
export async function firebaseGoogle(req, res) {
  const { idToken } = req.validated.body;
  const db = getDB();

  const decoded = await verifyFirebaseToken(idToken);

  if (!decoded?.email) {
    throw new AppError(401, "Google token has no email");
  }
  if (decoded.email_verified !== true) {
    throw new AppError(403, "Google email is not verified");
  }

  const email = String(decoded.email).trim().toLowerCase();
  const existing = await db.collection("users").findOne({ email });

  if (existing) {
    if (existing.status === "blocked") {
      throw new AppError(403, "Your account has been blocked");
    }

    // Link photo if the account had none; keep authProvider unchanged.
    if (!existing.photoURL && decoded.picture) {
      await db
        .collection("users")
        .updateOne(
          { _id: existing._id },
          { $set: { photoURL: decoded.picture, updatedAt: new Date() } },
        );
      existing.photoURL = decoded.picture;
    }

    await createSession(db, res, existing);
    return res.status(200).json({
      success: true,
      created: false,
      user: toSafeUser(existing),
    });
  }

  // New Google account: default role student, username from email prefix.
  const sourceForUsername = decoded.name || email.split("@")[0];
  const username = await generateUniqueUsername(db, sourceForUsername);
  const now = new Date();

  const doc = {
    name: decoded.name || email.split("@")[0],
    username,
    email,
    passwordHash: null,
    authProvider: "google",
    photoURL: decoded.picture ?? null,
    phone: null,
    bio: null,
    role: "student",
    status: "active",
    createdAt: now,
    updatedAt: now,
  };

  let result;
  try {
    result = await db.collection("users").insertOne(doc);
  } catch (err) {
    // Two parallel Google logins for a brand-new email: fall back to login.
    if (err?.code === 11000) {
      const raced = await db.collection("users").findOne({ email });
      if (!raced) throw err;
      if (raced.status === "blocked") {
        throw new AppError(403, "Your account has been blocked");
      }
      await createSession(db, res, raced);
      return res.status(200).json({
        success: true,
        created: false,
        user: toSafeUser(raced),
      });
    }
    throw err;
  }

  const user = { _id: result.insertedId, ...doc };
  await createSession(db, res, user);

  res.status(201).json({
    success: true,
    created: true,
    user: toSafeUser(user),
  });
}

// POST /api/auth/refresh
export async function refresh(req, res) {
  const db = getDB();
  const token = req.cookies?.[REFRESH_COOKIE];

  if (!token) {
    throw new AppError(401, "Refresh token is missing");
  }

  let payload;
  try {
    payload = verifyRefreshToken(token);
  } catch {
    clearAuthCookies(res);
    throw new AppError(401, "Refresh token is invalid or expired");
  }

  // Atomic rotation: only one request can revoke a still-active token.
  const now = new Date();
  const record = await db.collection("refreshTokens").findOneAndUpdate(
    { tokenHash: hashToken(token), revokedAt: null },
    { $set: { revokedAt: now } },
  );

  if (!record) {
    clearAuthCookies(res);
    throw new AppError(401, "Refresh token is invalid or was already used");
  }

  const user = await db
    .collection("users")
    .findOne({ _id: record.userId || new ObjectId(payload.sub) });

  if (!user) {
    clearAuthCookies(res);
    throw new AppError(401, "Account no longer exists");
  }
  if (user.status === "blocked") {
    clearAuthCookies(res);
    throw new AppError(403, "Your account has been blocked");
  }

  await createSession(db, res, user);
  res.status(200).json({ success: true });
}

// POST /api/auth/logout
export async function logout(req, res) {
  const db = getDB();
  const token = req.cookies?.[REFRESH_COOKIE];

  if (token) {
    await db.collection("refreshTokens").updateMany(
      { tokenHash: hashToken(token), revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
  }

  clearAuthCookies(res);
  res.status(200).json({ success: true });
}

// GET /api/auth/me (protected)
export async function me(req, res) {
  res.status(200).json({ success: true, user: toSafeUser(req.currentUser) });
}
