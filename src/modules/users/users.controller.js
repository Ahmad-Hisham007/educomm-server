import { ObjectId } from "mongodb";
import { getDB } from "../../config/db.js";
import { AppError } from "../../middlewares/error.middleware.js";
import { toSafeUser } from "../../utils/user.js";

// Sum helper for small aggregate pipelines.
async function sumPipeline(collection, match, field) {
  const result = await collection
    .aggregate([
      { $match: match },
      { $group: { _id: null, total: { $sum: `$${field}` } } },
    ])
    .toArray();
  return result[0]?.total ?? 0;
}

// GET /api/users/profile
export async function getProfile(req, res) {
  res.status(200).json({ success: true, user: toSafeUser(req.currentUser) });
}

// PUT /api/users/profile
export async function updateProfile(req, res) {
  const body = req.validated.body;
  const db = getDB();
  const update = {};

  if (body.name !== undefined) update.name = body.name;
  // Empty strings clear optional text fields to null.
  if (body.phone !== undefined) update.phone = body.phone === "" ? null : body.phone;
  if (body.photoURL !== undefined) update.photoURL = body.photoURL === "" ? null : body.photoURL;
  if (body.bio !== undefined) update.bio = body.bio === "" ? null : body.bio;
  update.updatedAt = new Date();

  const updated = await db
    .collection("users")
    .findOneAndUpdate(
      { _id: req.currentUser._id },
      { $set: update },
      { returnDocument: "after" },
    );

  res.status(200).json({ success: true, user: toSafeUser(updated) });
}

// GET /api/users/stats — role-based summary.
export async function getStats(req, res) {
  const db = getDB();
  const user = req.currentUser;
  const enrollments = db.collection("enrollments");
  const payments = db.collection("payments");
  const courses = db.collection("courses");
  const users = db.collection("users");

  if (user.role === "student") {
    const [enrolledCourses, totalSpent] = await Promise.all([
      enrollments.countDocuments({ studentId: user._id }),
      sumPipeline(payments, { studentId: user._id, status: "completed" }, "amount"),
    ]);
    return res.status(200).json({
      success: true,
      stats: { role: "student", enrolledCourses, totalSpent },
    });
  }

  if (user.role === "instructor") {
    const ownCourses = { instructorId: user._id, deletedAt: null };
    const [totalCourses, publishedCourses, totalStudents, totalRevenue] =
      await Promise.all([
        courses.countDocuments(ownCourses),
        courses.countDocuments({ ...ownCourses, status: "published" }),
        sumPipeline(courses, ownCourses, "enrolledCount"),
        sumPipeline(payments, { instructorId: user._id, status: "completed" }, "amount"),
      ]);
    return res.status(200).json({
      success: true,
      stats: {
        role: "instructor",
        totalCourses,
        publishedCourses,
        totalStudents,
        totalRevenue,
      },
    });
  }

  // Admin summary (simple platform totals).
  const [totalUsers, totalCourses, totalEnrollments, totalRevenue] =
    await Promise.all([
      users.countDocuments(),
      courses.countDocuments({ deletedAt: null }),
      enrollments.countDocuments(),
      sumPipeline(payments, { status: "completed" }, "amount"),
    ]);
  res.status(200).json({
    success: true,
    stats: {
      role: "admin",
      totalUsers,
      totalCourses,
      totalEnrollments,
      totalRevenue,
    },
  });
}
