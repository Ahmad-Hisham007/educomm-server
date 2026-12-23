import { getDB } from "../../config/db.js";
import { AppError } from "../../middlewares/error.middleware.js";
import { toPublicUser } from "../../utils/user.js";

// Escape user input before building a RegExp.
function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// GET /api/instructors — public list of active instructors.
export async function listInstructors(req, res) {
  const { search, page, limit } = req.validated.query;
  const db = getDB();

  const filter = { role: "instructor", status: "active" };
  if (search) {
    const regex = new RegExp(escapeRegex(search), "i");
    filter.$or = [{ name: regex }, { username: regex }];
  }

  const collection = db.collection("users");
  const [docs, total] = await Promise.all([
    collection
      .find(filter, { projection: { name: 1, username: 1, photoURL: 1, bio: 1 } })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    collection.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    items: docs.map(toPublicUser),
    page,
    limit,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / limit),
  });
}

// GET /api/instructors/:username — public profile + published courses.
export async function getInstructorByUsername(req, res) {
  const { username } = req.validated.params;
  const db = getDB();

  const instructor = await db.collection("users").findOne({
    username,
    role: "instructor",
    status: "active",
  });
  if (!instructor) {
    throw new AppError(404, "Instructor not found");
  }

  const courses = await db
    .collection("courses")
    .find({ instructorId: instructor._id, status: "published" })
    .sort({ createdAt: -1 })
    .toArray();

  res.status(200).json({
    success: true,
    instructor: { ...toPublicUser(instructor), createdAt: instructor.createdAt },
    courses,
  });
}
