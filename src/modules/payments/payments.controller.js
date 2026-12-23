import crypto from "node:crypto";
import { ObjectId } from "mongodb";
import { getDB } from "../../config/db.js";
import { getStripe } from "../../config/stripe.js";
import { AppError } from "../../middlewares/error.middleware.js";

// Trim course fields returned inside payment history/revenue rows.
function pickCourse(course) {
  if (!course) return null;
  return {
    _id: course._id,
    title: course.title,
    slug: course.slug,
    category: course.category,
    thumbnail: course.thumbnail,
    level: course.level,
    price: course.price,
  };
}

// Helper: payments for a filter with the related course attached.
async function paymentsWithCourse(db, filter) {
  const docs = await db
    .collection("payments")
    .aggregate([
      { $match: filter },
      { $sort: { createdAt: -1 } },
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

  return docs.map((doc) => ({ ...doc, course: pickCourse(doc.course) }));
}

// POST /api/payments/create-intent — start payment for an enrolled paid course.
export async function createIntent(req, res) {
  const { enrollmentId } = req.validated.body;
  const db = getDB();
  const studentId = req.currentUser._id;

  const enrollment = await db.collection("enrollments").findOne({
    _id: new ObjectId(enrollmentId),
    studentId,
  });
  if (!enrollment) {
    throw new AppError(404, "Enrollment not found");
  }
  if (enrollment.paymentStatus === "paid") {
    throw new AppError(409, "Payment already completed for this enrollment");
  }
  if (enrollment.paymentStatus === "free") {
    throw new AppError(400, "This course is free, no payment is required");
  }

  const course = await db
    .collection("courses")
    .findOne({ _id: enrollment.courseId });
  if (!course) {
    throw new AppError(404, "Course not found");
  }

  // Stripe expects the smallest currency unit (poysha for BDT).
  const amount = Math.round(course.price * 100);

  let transactionId;
  let clientSecret;
  let mock;
  const stripe = getStripe();

  if (stripe) {
    const intent = await stripe.paymentIntents.create({
      amount,
      currency: "bdt",
      automatic_payment_methods: { enabled: true },
      metadata: {
        enrollmentId: String(enrollment._id),
        studentId: String(studentId),
        courseId: String(course._id),
      },
    });
    transactionId = intent.id;
    clientSecret = intent.client_secret;
    mock = false;
  } else {
    // Mock mode: clearly-labelled fake identifiers, no real money involved.
    transactionId = `mock_pi_${crypto.randomBytes(12).toString("hex")}`;
    clientSecret = `mock_secret_${crypto.randomBytes(12).toString("hex")}`;
    mock = true;
  }

  const now = new Date();
  const doc = {
    enrollmentId: enrollment._id,
    courseId: course._id,
    studentId,
    instructorId: enrollment.instructorId ?? course.instructorId,
    amount: course.price,
    currency: "BDT",
    status: "pending",
    transactionId,
    createdAt: now,
  };
  const result = await db.collection("payments").insertOne(doc);

  res.status(201).json({
    success: true,
    payment: {
      _id: String(result.insertedId),
      enrollmentId: String(enrollment._id),
      courseId: String(course._id),
      amount: course.price,
      currency: "BDT",
      transactionId,
      clientSecret,
      status: "pending",
      mock,
    },
  });
}

// POST /api/payments/confirm — confirm payment and activate the enrollment.
export async function confirmPayment(req, res) {
  const { enrollmentId, transactionId } = req.validated.body;
  const db = getDB();
  const studentId = req.currentUser._id;

  const enrollments = db.collection("enrollments");
  const payments = db.collection("payments");

  const enrollment = await enrollments.findOne({
    _id: new ObjectId(enrollmentId),
    studentId,
  });
  if (!enrollment) {
    throw new AppError(404, "Enrollment not found");
  }
  if (enrollment.paymentStatus === "paid") {
    throw new AppError(409, "Payment already completed for this enrollment");
  }
  if (enrollment.paymentStatus === "free") {
    throw new AppError(409, "Payment is not required for this enrollment");
  }

  // One transactionId can only confirm one payment.
  const used = await payments.findOne({ transactionId, status: "completed" });
  if (used) {
    throw new AppError(409, "This transaction has already been used");
  }

  const course = await db
    .collection("courses")
    .findOne({ _id: enrollment.courseId });
  if (!course) {
    throw new AppError(404, "Course not found");
  }

  const now = new Date();
  const pending = await payments.findOne({
    enrollmentId: enrollment._id,
    transactionId,
    status: "pending",
  });

  let payment;
  if (pending) {
    // Reuse the pending row created by create-intent.
    payment = await payments.findOneAndUpdate(
      { _id: pending._id, status: "pending" },
      { $set: { status: "completed", createdAt: now } },
      { returnDocument: "after" },
    );
    if (!payment) {
      throw new AppError(409, "This transaction has already been used");
    }
  } else {
    const doc = {
      enrollmentId: enrollment._id,
      courseId: course._id,
      studentId,
      instructorId: enrollment.instructorId ?? course.instructorId,
      amount: course.price,
      currency: "BDT",
      status: "completed",
      transactionId,
      createdAt: now,
    };
    const result = await payments.insertOne(doc);
    payment = { _id: result.insertedId, ...doc };
  }

  await enrollments.updateOne(
    { _id: enrollment._id },
    { $set: { paymentStatus: "paid", enrollmentStatus: "active", updatedAt: now } },
  );

  res.status(200).json({ success: true, payment });
}

// GET /api/payments/history — student payment history with course details.
export async function history(req, res) {
  const db = getDB();
  const items = await paymentsWithCourse(db, { studentId: req.currentUser._id });
  res.status(200).json({ success: true, items, total: items.length });
}

// GET /api/payments/revenue — instructor earnings for own courses.
export async function revenue(req, res) {
  const db = getDB();
  const filter = { instructorId: req.currentUser._id, status: "completed" };

  const [summaryRow] = await db
    .collection("payments")
    .aggregate([
      { $match: filter },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: "$amount" },
          totalTransactions: { $sum: 1 },
        },
      },
    ])
    .toArray();

  const transactions = await paymentsWithCourse(db, filter);

  res.status(200).json({
    success: true,
    summary: {
      totalRevenue: summaryRow?.totalRevenue ?? 0,
      totalTransactions: summaryRow?.totalTransactions ?? 0,
    },
    transactions,
  });
}
