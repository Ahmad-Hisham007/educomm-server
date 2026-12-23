import crypto from "node:crypto";

// Lowercase, URL-safe slug: "Web Dev 101!" -> "web-dev-101"
export function slugify(input) {
  return String(input || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// Random digits for username/slug suffixes (e.g. 4821).
export function randomDigits(length = 4) {
  let out = "";
  while (out.length < length) {
    out += crypto.randomInt(0, 10);
  }
  return out;
}

// Auto-generate a unique username like "rahim-ahmed-4821" (max 30 chars total).
// Checks the users collection; the unique index is the final guard.
export async function generateUniqueUsername(db, source) {
  let base = String(source || "").trim().toLowerCase();
  if (base.includes("@")) {
    base = base.split("@")[0];
  }
  base = slugify(base).slice(0, 24).replace(/-+$/g, "") || "user";

  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate = `${base}-${randomDigits(4)}`;
    const exists = await db.collection("users").findOne({ username: candidate });
    if (!exists) return candidate;
  }

  // Extremely unlikely fallback: add more random digits.
  return `${base.slice(0, 18)}-${randomDigits(8)}`;
}

// Auto-generate a unique course slug from its title.
export async function generateUniqueCourseSlug(db, title) {
  const base = slugify(title).slice(0, 60).replace(/-+$/g, "") || "course";

  const plain = await db.collection("courses").findOne({ slug: base });
  if (!plain) return base;

  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate = `${base}-${randomDigits(4)}`;
    const exists = await db.collection("courses").findOne({ slug: candidate });
    if (!exists) return candidate;
  }

  return `${base.slice(0, 48)}-${randomDigits(8)}`;
}
