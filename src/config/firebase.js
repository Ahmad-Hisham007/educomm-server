import { initializeApp, cert, getApps } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { AppError } from "../middlewares/error.middleware.js";

let initialized = false;

function normalizeKey(raw) {
  // .env stores "\n" as literal backslash-n; convert to real newlines.
  return String(raw || "").replace(/\\n/g, "\n").trim();
}

function loadServiceAccount() {
  const json = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (json) {
    try {
      const parsed = JSON.parse(json);
      if (parsed.private_key) parsed.private_key = normalizeKey(parsed.private_key);
      return parsed;
    } catch {
      throw new AppError(503, "Google login is not configured");
    }
  }

  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY;

  if (!projectId || !clientEmail || !privateKey) return null;

  return {
    projectId: projectId.trim(),
    clientEmail: clientEmail.trim(),
    privateKey: normalizeKey(privateKey),
  };
}

// Lazy init so a missing/bad Firebase config never crashes server boot;
// only the Google endpoint returns 503 in that case.
function ensureInitialized() {
  if (initialized) return;
  if (getApps().length > 0) {
    initialized = true;
    return;
  }

  const serviceAccount = loadServiceAccount();
  if (!serviceAccount) {
    throw new AppError(503, "Google login is not configured");
  }

  try {
    initializeApp({
      credential: cert(serviceAccount),
      projectId: serviceAccount.projectId,
    });
    initialized = true;
  } catch {
    throw new AppError(503, "Google login is not configured");
  }
}

// Verifies a Firebase client idToken and returns the decoded payload.
export async function verifyFirebaseToken(idToken) {
  ensureInitialized();
  try {
    return await getAuth().verifyIdToken(idToken);
  } catch {
    throw new AppError(401, "Invalid or expired Google token");
  }
}
