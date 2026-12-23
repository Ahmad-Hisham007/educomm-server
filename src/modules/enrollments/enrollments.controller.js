import { ObjectId } from "mongodb";
import { getDB } from "../../config/db.js";
import { AppError } from "../../middlewares/error.middleware.js";

// POST /api/enrollments — student enrolls in a published course.
export async function createEnrollment(req, res) {
  const { courseId } = req.validated.body;
  const db = getDB();
  const studentId = req.currentUser._id;
  const courseOid = new ObjectId(courseId);

  const courses = db.collection("courses");
  const enrollments = db.collection("enrollments");

  const course = await courses.findOne({
    _id: courseOid,
    status: "published",
    deletedAt: null,
  });
  if (!course) {
    throw new AppError(404, "Course not found");
  }

  // Early duplicate check for a clear message; the unique index is the
  // final guard for parallel requests.
  const existing = await enrollments.findOne({ courseId: courseOid, studentId });
  if (existing) {
    throw new AppError(409, "You are already enrolled in this course");
  }

  // Atomic seat lock: only one request can take the last seat.
  const locked = await courses.findOneAndUpdate(
    { _id: courseOid, status: "published", availableSeats: { $gt: 0 } },
    { $inc: { availableSeats: -1, enrolledCount: 1 } },
    { returnDocument: "after" },
  );
  if (!locked) {
    throw new AppError(409, "No seats available for this course");
  }

  const now = new Date();
  const doc = {
    courseId: locked._id,
    studentId,
    instructorId: locked.instructorId,
    paymentStatus: locked.price === 0 ? "free" : "pending",
    enrollmentStatus: "active",
    progress: 0,
    enrolledAt: now,
    updatedAt: now,
  };

  let result;
  try {
    result = await enrollments.insertOne(doc);
  } catch (err) {
    // Insert failed: give the seat back so counts stay accurate.
    await courses.updateOne(
      { _id: courseOid },
      { $inc: { availableSeats: 1, enrolledCount: -1 } },
    );
    if (err?.code === 11000) {
      throw new AppError(409, "You are already enrolled in this course");
    }
    throw err;
  }

  res.status(201).json({
    success: true,
    enrollment: { _id: String(result.insertedId), ...doc },
  });
}

// GET /api/enrollments/my-courses — student's enrollments with course details.
export async function myCourses(req, res) {
  const db = getDB();
  const items = await db
    .collection("enrollments")
    .aggregate([
      { $match: { studentId: req.currentUser._id } },
      { $sort: { enrolledAt: -1 } },
      {
        $lookup: {
          from: "courses",
          localField: "courseId",
          foreignField: "_id",
          as: "course",
        },
      },
      {
        $addFields: {
          course: { $ifNull: [{ $arrayElemAt: ["$course", 0] }, null] },
        },
      },
    ])
    .toArray();

  res.status(200).json({ success: true, items, total: items.length });
}

// PATCH /api/enrollments/:id/progress — student updates own progress.
export async function updateProgress(req, res) {
  const { id } = req.validated.params;
  const { progress } = req.validated.body;
  const db = getDB();
  const enrollments = db.collection("enrollments");
  const oid = new ObjectId(id);

  const enrollment = await enrollments.findOne({ _id: oid });
  if (!enrollment) {
    throw new AppError(404, "Enrollment not found");
  }
  if (String(enrollment.studentId) !== String(req.currentUser._id)) {
    throw new AppError(403, "Forbidden: you do not own this resource");
  }

  // 100 completes the course; a cancelled enrollment stays cancelled.
  const enrollmentStatus =
    enrollment.enrollmentStatus === "cancelled"
      ? "cancelled"
      : progress === 100
        ? "completed"
        : "active";

  const updated = await enrollments.findOneAndUpdate(
    { _id: oid },
    { $set: { progress, enrollmentStatus, updatedAt: new Date() } },
    { returnDocument: "after" },
  );

  res.status(200).json({ success: true, enrollment: updated });
}
