import { ObjectId } from "mongodb";
import { getDB } from "../../config/db.js";
import { AppError } from "../../middlewares/error.middleware.js";
import { generateUniqueCourseSlug } from "../../utils/slug.js";

const OBJECT_ID_RE = /^[0-9a-fA-F]{24}$/;

// Escape user input before building a RegExp.
function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Return the course if the current user may modify it (owner or admin).
function assertCanModify(course, currentUser) {
  if (currentUser.role === "admin") return;
  if (String(course.instructorId) !== String(currentUser._id)) {
    throw new AppError(403, "Forbidden: you do not own this resource");
  }
}

// GET /api/courses — public catalog (published only).
export async function listCourses(req, res) {
  const { search, category, level, language, minPrice, maxPrice, sort, page, limit } =
    req.validated.query;
  const db = getDB();
  const collection = db.collection("courses");

  const filter = { status: "published" };

  if (search) {
    const regex = new RegExp(escapeRegex(search), "i");
    filter.$or = [{ title: regex }, { description: regex }, { category: regex }];
  }
  if (category) {
    filter.category = {
      $regex: `^${escapeRegex(category)}$`,
      $options: "i",
    };
  }
  if (level) filter.level = level;
  if (language) filter.language = language;
  if (minPrice !== undefined || maxPrice !== undefined) {
    filter.price = {};
    if (minPrice !== undefined) filter.price.$gte = minPrice;
    if (maxPrice !== undefined) filter.price.$lte = maxPrice;
  }

  const sortMap = {
    newest: { createdAt: -1 },
    "price-low": { price: 1, createdAt: -1 },
    "price-high": { price: -1, createdAt: -1 },
    popular: { enrolledCount: -1, createdAt: -1 },
  };

  const [items, total] = await Promise.all([
    collection
      .find(filter)
      .sort(sortMap[sort])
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

// GET /api/courses/:slugOrId — single published course.
export async function getCourse(req, res) {
  const { slugOrId } = req.validated.params;
  const db = getDB();

  const filter = OBJECT_ID_RE.test(slugOrId)
    ? { _id: new ObjectId(slugOrId), status: "published" }
    : { slug: slugOrId.toLowerCase(), status: "published" };

  const course = await db.collection("courses").findOne(filter);
  if (!course) {
    throw new AppError(404, "Course not found");
  }

  res.status(200).json({ success: true, course });
}

// GET /api/courses/instructor/my-courses — instructor's own courses.
export async function myCourses(req, res) {
  const db = getDB();
  const items = await db
    .collection("courses")
    .find({ instructorId: req.currentUser._id, deletedAt: null })
    .sort({ createdAt: -1 })
    .toArray();

  res.status(200).json({ success: true, items, total: items.length });
}

// POST /api/courses — instructor creates a course (default status pending).
export async function createCourse(req, res) {
  const body = req.validated.body;
  const db = getDB();
  const currentUser = req.currentUser;
  const now = new Date();

  const buildDoc = async () => {
    const slug = await generateUniqueCourseSlug(db, body.title);
    return {
      ...body,
      language: body.language ?? "Bangla",
      totalLessons: body.totalLessons ?? 0,
      slug,
      currency: "BDT",
      availableSeats: body.totalSeats,
      enrolledCount: 0,
      rating: 0,
      totalReviews: 0,
      instructorId: currentUser._id,
      instructorName: currentUser.name,
      instructorUsername: currentUser.username,
      instructorEmail: currentUser.email,
      status: "pending",
      createdAt: now,
      updatedAt: now,
    };
  };

  // Unique slug index is the final guard; retry once if two titles race.
  let doc = await buildDoc();
  let result;
  try {
    result = await db.collection("courses").insertOne(doc);
  } catch (err) {
    if (err?.code !== 11000) throw err;
    doc = await buildDoc();
    result = await db.collection("courses").insertOne(doc);
  }

  res.status(201).json({
    success: true,
    course: { _id: String(result.insertedId), ...doc },
  });
}

// PUT /api/courses/:id — instructor owner or admin.
export async function updateCourse(req, res) {
  const { id } = req.validated.params;
  const body = req.validated.body;
  const db = getDB();
  const collection = db.collection("courses");

  const course = await collection.findOne({ _id: new ObjectId(id) });
  if (!course) {
    throw new AppError(404, "Course not found");
  }
  assertCanModify(course, req.currentUser);

  const update = { ...body };

  if (body.totalSeats !== undefined) {
    if (body.totalSeats < course.enrolledCount) {
      throw new AppError(400, "totalSeats cannot be less than enrolledCount");
    }
    update.availableSeats = body.totalSeats - course.enrolledCount;
  }
  update.updatedAt = new Date();

  const updated = await collection.findOneAndUpdate(
    { _id: course._id },
    { $set: update },
    { returnDocument: "after" },
  );

  res.status(200).json({ success: true, course: updated });
}

// DELETE /api/courses/:id — hard delete, or soft delete if enrollments exist.
export async function deleteCourse(req, res) {
  const { id } = req.validated.params;
  const db = getDB();
  const collection = db.collection("courses");

  const course = await collection.findOne({ _id: new ObjectId(id) });
  if (!course) {
    throw new AppError(404, "Course not found");
  }
  assertCanModify(course, req.currentUser);

  const enrollmentCount = await db
    .collection("enrollments")
    .countDocuments({ courseId: course._id });

  if (enrollmentCount > 0) {
    const now = new Date();
    await collection.updateOne(
      { _id: course._id },
      { $set: { status: "rejected", deletedAt: now, updatedAt: now } },
    );
    return res.status(200).json({
      success: true,
      message: "Course archived because it has enrollments",
      softDeleted: true,
    });
  }

  await collection.deleteOne({ _id: course._id });
  res.status(200).json({
    success: true,
    message: "Course deleted",
    softDeleted: false,
  });
}
