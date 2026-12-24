import { ObjectId } from "mongodb";
import { getDB } from "../../config/db.js";
import { AppError } from "../../middlewares/error.middleware.js";
import { toSafeUser } from "../../utils/user.js";

// Escape user input before building a RegExp.
function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Turn a group-by aggregation result into a plain object with every key
// present (zero for groups that have no documents yet).
async function groupCounts(collection, match, field, keys) {
  const rows = await collection
    .aggregate([
      { $match: match },
      { $group: { _id: `$${field}`, count: { $sum: 1 } } },
    ])
    .toArray();

  const out = Object.fromEntries(keys.map((key) => [key, 0]));
  for (const row of rows) {
    out[row._id] = row.count;
  }
  return out;
}

// GET /api/admin/users — list users with optional filters.
export async function listUsers(req, res) {
  const { search, role, status, page, limit } = req.validated.query;
  const collection = getDB().collection("users");

  const filter = {};
  if (search) {
    const regex = new RegExp(escapeRegex(search), "i");
    filter.$or = [{ name: regex }, { email: regex }, { username: regex }];
  }
  if (role) filter.role = role;
  if (status) filter.status = status;

  const [docs, total] = await Promise.all([
    collection
      .find(filter, { projection: { passwordHash: 0 } })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    collection.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    items: docs.map(toSafeUser),
    page,
    limit,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / limit),
  });
}

// PATCH /api/admin/users/:id/role
export async function updateUserRole(req, res) {
  const { id } = req.validated.params;
  const { role } = req.validated.body;

  // Guard: an admin must not remove their own admin role (platform lockout).
  if (id === String(req.currentUser._id)) {
    throw new AppError(403, "You cannot change your own role");
  }

  const updated = await getDB()
    .collection("users")
    .findOneAndUpdate(
      { _id: new ObjectId(id) },
      { $set: { role, updatedAt: new Date() } },
      { returnDocument: "after", projection: { passwordHash: 0 } },
    );

  if (!updated) {
    throw new AppError(404, "User not found");
  }

  res.status(200).json({ success: true, user: toSafeUser(updated) });
}

// PATCH /api/admin/users/:id/status — block or unblock an account.
export async function updateUserStatus(req, res) {
  const { id } = req.validated.params;
  const { status } = req.validated.body;

  // Guard: an admin must not block their own account.
  if (id === String(req.currentUser._id)) {
    throw new AppError(403, "You cannot change your own status");
  }

  const db = getDB();
  const updated = await db
    .collection("users")
    .findOneAndUpdate(
      { _id: new ObjectId(id) },
      { $set: { status, updatedAt: new Date() } },
      { returnDocument: "after", projection: { passwordHash: 0 } },
    );

  if (!updated) {
    throw new AppError(404, "User not found");
  }

  // Blocking revokes every refresh token so the user cannot mint new access
  // tokens. Existing access tokens are still rejected by requireActiveUser.
  if (status === "blocked") {
    await db.collection("refreshTokens").deleteMany({ userId: updated._id });
  }

  res.status(200).json({ success: true, user: toSafeUser(updated) });
}

// GET /api/admin/courses — every non-deleted course for moderation.
export async function listCourses(req, res) {
  const { search, status, category, page, limit } = req.validated.query;
  const collection = getDB().collection("courses");

  const filter = { deletedAt: null };
  if (search) {
    const regex = new RegExp(escapeRegex(search), "i");
    filter.$or = [
      { title: regex },
      { description: regex },
      { instructorName: regex },
    ];
  }
  if (status) filter.status = status;
  if (category) {
    filter.category = { $regex: `^${escapeRegex(category)}$`, $options: "i" };
  }

  const [items, total] = await Promise.all([
    collection
      .find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    collection.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    items,
    page,
    limit,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / limit),
  });
}

// PATCH /api/admin/courses/:id/status — approve or reject a course.
export async function updateCourseStatus(req, res) {
  const { id } = req.validated.params;
  const { status } = req.validated.body;
  const now = new Date();

  const updated = await getDB()
    .collection("courses")
    .findOneAndUpdate(
      { _id: new ObjectId(id), deletedAt: null },
      {
        $set: {
          status,
          updatedAt: now,
          reviewedBy: req.currentUser._id,
          reviewedAt: now,
        },
      },
      { returnDocument: "after" },
    );

  if (!updated) {
    throw new AppError(404, "Course not found");
  }

  res.status(200).json({ success: true, course: updated });
}

// Trim joined docs on admin payment rows to basic, admin-safe fields.
function pickPaymentDetails(doc) {
  const course = doc.course?.[0];
  const student = doc.student?.[0];
  const instructor = doc.instructor?.[0];

  return {
    _id: doc._id,
    enrollmentId: doc.enrollmentId,
    courseId: doc.courseId,
    studentId: doc.studentId,
    instructorId: doc.instructorId,
    amount: doc.amount,
    currency: doc.currency,
    status: doc.status,
    transactionId: doc.transactionId,
    createdAt: doc.createdAt,
    course: course
      ? { _id: course._id, title: course.title, slug: course.slug }
      : null,
    student: student
      ? { _id: student._id, name: student.name, username: student.username }
      : null,
    instructor: instructor ? { _id: instructor._id, name: instructor.name } : null,
  };
}

// GET /api/admin/payments — paginated payments with basic related docs.
export async function listPayments(req, res) {
  const { status, page, limit } = req.validated.query;
  const collection = getDB().collection("payments");

  const filter = {};
  if (status) filter.status = status;

  const [docs, total] = await Promise.all([
    collection
      .aggregate([
        { $match: filter },
        { $sort: { createdAt: -1 } },
        { $skip: (page - 1) * limit },
        { $limit: limit },
        {
          $lookup: {
            from: "courses",
            localField: "courseId",
            foreignField: "_id",
            as: "course",
          },
        },
        {
          $lookup: {
            from: "users",
            localField: "studentId",
            foreignField: "_id",
            as: "student",
          },
        },
        {
          $lookup: {
            from: "users",
            localField: "instructorId",
            foreignField: "_id",
            as: "instructor",
          },
        },
      ])
      .toArray(),
    collection.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    data: {
      items: docs.map(pickPaymentDetails),
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  });
}

// GET /api/admin/reports — platform totals that reconcile with collections.
export async function reports(req, res) {
  const db = getDB();
  const users = db.collection("users");
  const courses = db.collection("courses");
  const enrollments = db.collection("enrollments");
  const payments = db.collection("payments");

  // Last 6 calendar months in UTC, oldest first.
  const now = new Date();
  const monthKeys = [];
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    monthKeys.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  const firstMonth = new Date(`${monthKeys[0]}-01T00:00:00.000Z`);

  const [
    totalUsers,
    totalCourses,
    totalEnrollments,
    completedPayments,
    revenueRows,
    usersByRole,
    coursesByStatus,
    enrollmentsByPaymentStatus,
    revenueRowsByMonth,
  ] = await Promise.all([
    users.countDocuments(),
    courses.countDocuments({ deletedAt: null }),
    enrollments.countDocuments(),
    payments.countDocuments({ status: "completed" }),
    payments
      .aggregate([
        { $match: { status: "completed" } },
        { $group: { _id: null, total: { $sum: "$amount" } } },
      ])
      .toArray(),
    groupCounts(users, {}, "role", ["student", "instructor", "admin"]),
    groupCounts(courses, { deletedAt: null }, "status", [
      "draft",
      "pending",
      "published",
      "rejected",
    ]),
    groupCounts(enrollments, {}, "paymentStatus", ["free", "pending", "paid"]),
    payments
      .aggregate([
        {
          $match: {
            status: "completed",
            createdAt: { $gte: firstMonth },
          },
        },
        {
          $group: {
            _id: {
              $dateToString: { format: "%Y-%m", date: "$createdAt", timezone: "UTC" },
            },
            revenue: { $sum: "$amount" },
            transactions: { $sum: 1 },
          },
        },
      ])
      .toArray(),
  ]);

  const monthMap = new Map(revenueRowsByMonth.map((row) => [row._id, row]));
  const revenueByMonth = monthKeys.map((month) => ({
    month,
    revenue: monthMap.get(month)?.revenue ?? 0,
    transactions: monthMap.get(month)?.transactions ?? 0,
  }));

  res.status(200).json({
    success: true,
    totals: {
      users: totalUsers,
      courses: totalCourses,
      enrollments: totalEnrollments,
      completedPayments,
      revenue: revenueRows[0]?.total ?? 0,
    },
    usersByRole,
    coursesByStatus,
    enrollmentsByPaymentStatus,
    revenueByMonth,
  });
}
