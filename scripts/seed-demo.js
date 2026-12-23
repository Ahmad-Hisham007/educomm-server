// One-time demo content seeder for local development.
// Demo data is identified by the @educomm.test emails and the demo course slugs
// below — real users/courses in the same database are never touched.
//
// Usage:
//   npm run seed         -> replace previous demo data with fresh demo data
//   npm run seed:clean   -> remove demo data only

import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import bcrypt from "bcryptjs";
import { MongoClient } from "mongodb";
import { generateUniqueCourseSlug, slugify } from "../src/utils/slug.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
config({ path: path.resolve(__dirname, "../.env"), quiet: true });

const args = new Set(process.argv.slice(2));
const CLEAN_ONLY = args.has("--clean");
const FORCE = args.has("--force");

if (process.env.NODE_ENV === "production" && !FORCE) {
  console.error("Refusing to seed demo data when NODE_ENV=production (pass --force to override).");
  process.exit(1);
}

const DEMO_DOMAIN = "@educomm.test";
const DEMO_PASSWORD = "Demo@1234";
const BCRYPT_ROUNDS = 10;
const DAY_MS = 24 * 60 * 60 * 1000;

const now = new Date();
const daysAgo = (days, hour = 9) =>
  new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() - days,
      hour,
      0,
      0,
    ),
  );
// Date in the month `monthsAgo` back (UTC), e.g. for spreading payments across
// the 6-month revenue chart.
const monthDay = (monthsAgo, day = 12) =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthsAgo, day, 12, 0, 0));

// ---------------------------------------------------------------------------
// Demo users
// ---------------------------------------------------------------------------
const demoUsers = [
  {
    name: "Admin Demo",
    username: "admin-demo",
    email: `admin${DEMO_DOMAIN}`,
    role: "admin",
    phone: "+8801700000001",
    bio: "Platform administrator (demo account).",
    photoURL: "https://i.pravatar.cc/150?img=68",
  },
  {
    name: "Ayesha Karim",
    username: "ayesha-karim",
    email: `ayesha${DEMO_DOMAIN}`,
    role: "instructor",
    phone: "+8801700000002",
    bio: "Full-stack developer and instructor with 8 years of experience building web apps.",
    photoURL: "https://i.pravatar.cc/150?img=47",
  },
  {
    name: "Rahim Uddin",
    username: "rahim-uddin",
    email: `rahim${DEMO_DOMAIN}`,
    role: "instructor",
    phone: "+8801700000003",
    bio: "Mathematics and data science teacher who loves making hard topics simple.",
    photoURL: "https://i.pravatar.cc/150?img=12",
  },
  {
    name: "Nusrat Jahan",
    username: "nusrat-jahan",
    email: `student${DEMO_DOMAIN}`,
    role: "student",
    phone: null,
    bio: "Learning web development and design.",
    photoURL: "https://i.pravatar.cc/150?img=32",
  },
  {
    name: "Tanvir Hasan",
    username: "tanvir-hasan",
    email: `student2${DEMO_DOMAIN}`,
    role: "student",
    phone: null,
    bio: "Data science enthusiast preparing for university.",
    photoURL: "https://i.pravatar.cc/150?img=15",
  },
];

// ---------------------------------------------------------------------------
// Demo courses (created newest first). `instructor` is a demo user email.
// ---------------------------------------------------------------------------
const demoCourses = [
  {
    title: "Complete React & Next.js Bootcamp",
    description:
      "Build modern, production-ready web apps with React, Next.js App Router, and Tailwind CSS. Includes hooks, routing, data fetching, and a capstone project.",
    thumbnail: "https://picsum.photos/seed/react-nextjs/800/450",
    category: "Web Development",
    level: "intermediate",
    language: "English",
    price: 2500,
    totalSeats: 40,
    totalLessons: 120,
    durationHours: 42,
    instructor: "ayesha@educomm.test",
    status: "published",
  },
  {
    title: "JavaScript Fundamentals for Beginners",
    description:
      "Start from zero and learn variables, functions, arrays, objects, DOM manipulation, and async JavaScript with hands-on exercises.",
    thumbnail: "https://picsum.photos/seed/js-fundamentals/800/450",
    category: "Web Development",
    level: "beginner",
    language: "Bangla",
    price: 0,
    totalSeats: 60,
    totalLessons: 48,
    durationHours: 18,
    instructor: "rahim@educomm.test",
    status: "published",
  },
  {
    title: "Node.js & Express API Masterclass",
    description:
      "Design and ship REST APIs with Node.js, Express, MongoDB, and JWT cookies. Covers validation, error handling, pagination, and secure auth flows.",
    thumbnail: "https://picsum.photos/seed/node-express/800/450",
    category: "Web Development",
    level: "advanced",
    language: "English",
    price: 3500,
    totalSeats: 30,
    totalLessons: 90,
    durationHours: 36,
    instructor: "rahim@educomm.test",
    status: "published",
  },
  {
    title: "Python for Data Science",
    description:
      "Learn Python programming for data analysis with pandas, NumPy, and Matplotlib. Work with real datasets and build your first analysis notebook.",
    thumbnail: "https://picsum.photos/seed/python-data/800/450",
    category: "Data Science",
    level: "beginner",
    language: "English",
    price: 2000,
    totalSeats: 50,
    totalLessons: 75,
    durationHours: 30,
    instructor: "ayesha@educomm.test",
    status: "published",
  },
  {
    title: "Machine Learning Basics with scikit-learn",
    description:
      "Understand regression, classification, clustering, and model evaluation with hands-on scikit-learn projects in Python.",
    thumbnail: "https://picsum.photos/seed/ml-basics/800/450",
    category: "Data Science",
    level: "intermediate",
    language: "English",
    price: 4500,
    totalSeats: 25,
    totalLessons: 60,
    durationDays: 45,
    instructor: "ayesha@educomm.test",
    status: "published",
  },
  {
    title: "UI/UX Design with Figma",
    description:
      "Design clean, user-friendly interfaces and prototypes in Figma. Learn wireframing, typography, color systems, and usability basics.",
    thumbnail: "https://picsum.photos/seed/ui-ux-figma/800/450",
    category: "Design",
    level: "beginner",
    language: "Bangla",
    price: 1500,
    totalSeats: 35,
    totalLessons: 40,
    durationHours: 20,
    instructor: "ayesha@educomm.test",
    status: "published",
  },
  {
    title: "Spoken English for Everyday Life",
    description:
      "Practice daily conversations, pronunciation, and confidence in spoken English with simple, real-life dialogues.",
    thumbnail: "https://picsum.photos/seed/spoken-english/800/450",
    category: "Language",
    level: "beginner",
    language: "Bangla",
    price: 800,
    totalSeats: 45,
    totalLessons: 30,
    durationDays: 60,
    instructor: "rahim@educomm.test",
    status: "published",
  },
  {
    title: "IELTS Preparation: Reading & Writing",
    description:
      "Master IELTS reading strategies and writing task structures with timed practice tests and band-score feedback.",
    thumbnail: "https://picsum.photos/seed/ielts-prep/800/450",
    category: "Exam Prep",
    level: "intermediate",
    language: "English",
    price: 3000,
    totalSeats: 30,
    totalLessons: 55,
    durationDays: 50,
    instructor: "rahim@educomm.test",
    status: "published",
  },
  {
    title: "Digital Marketing & Social Media Growth",
    description:
      "Learn content strategy, Facebook and Instagram ads, analytics, and how to grow a small business online on a budget.",
    thumbnail: "https://picsum.photos/seed/digital-marketing/800/450",
    category: "Business",
    level: "beginner",
    language: "Bangla",
    price: 1200,
    totalSeats: 40,
    totalLessons: 36,
    durationHours: 16,
    instructor: "ayesha@educomm.test",
    status: "published",
  },
  {
    title: "Basic Mathematics for SSC Students",
    description:
      "A complete revision course for SSC mathematics: algebra, geometry, trigonometry, and past paper solutions explained step by step.",
    thumbnail: "https://picsum.photos/seed/ssc-math/800/450",
    category: "Mathematics",
    level: "beginner",
    language: "Bangla",
    price: 0,
    totalSeats: 80,
    totalLessons: 64,
    durationDays: 90,
    instructor: "rahim@educomm.test",
    status: "published",
  },
  {
    title: "Physics Crash Course: Mechanics",
    description:
      "Quickly revise motion, forces, energy, and momentum with clear explanations and exam-style practice problems.",
    thumbnail: "https://picsum.photos/seed/physics-mechanics/800/450",
    category: "Science",
    level: "intermediate",
    language: "Bangla",
    price: 500,
    totalSeats: 40,
    totalLessons: 44,
    durationHours: 22,
    instructor: "rahim@educomm.test",
    status: "published",
  },
  {
    title: "Advanced CSS & Tailwind Layouts",
    description:
      "Deep dive into modern CSS layout: flexbox, grid, container queries, animations, and component-driven styling with Tailwind CSS.",
    thumbnail: "https://picsum.photos/seed/advanced-css/800/450",
    category: "Design",
    level: "advanced",
    language: "English",
    price: 1800,
    totalSeats: 30,
    totalLessons: 32,
    durationHours: 14,
    instructor: "ayesha@educomm.test",
    status: "pending",
  },
  {
    title: "Docker & DevOps Essentials",
    description:
      "Learn containers, images, Docker Compose, and basic CI/CD workflows for deploying web applications reliably.",
    thumbnail: "https://picsum.photos/seed/docker-devops/800/450",
    category: "Web Development",
    level: "intermediate",
    language: "English",
    price: 2800,
    totalSeats: 25,
    totalLessons: 50,
    durationHours: 24,
    instructor: "rahim@educomm.test",
    status: "pending",
  },
  {
    title: "Creative Writing for Beginners",
    description:
      "Find your voice and write short stories, essays, and blog posts with weekly prompts and simple editing techniques.",
    thumbnail: "https://picsum.photos/seed/creative-writing/800/450",
    category: "Language",
    level: "beginner",
    language: "English",
    price: 900,
    totalSeats: 30,
    totalLessons: 24,
    durationHours: 12,
    instructor: "ayesha@educomm.test",
    status: "rejected",
  },
  {
    title: "SQL for Data Analysis",
    description:
      "Learn SELECT, JOIN, GROUP BY, subqueries, and window functions by answering real business questions with SQL.",
    thumbnail: "https://picsum.photos/seed/sql-analysis/800/450",
    category: "Data Science",
    level: "beginner",
    language: "English",
    price: 1600,
    totalSeats: 35,
    totalLessons: 45,
    durationHours: 20,
    instructor: "rahim@educomm.test",
    status: "draft",
  },
];

// ---------------------------------------------------------------------------
// Demo enrollments + payments
// paidMonthsAgo: 0 = current month, 1 = last month, etc. (spreads the revenue chart)
// ---------------------------------------------------------------------------
const demoEnrollments = [
  {
    courseTitle: "JavaScript Fundamentals for Beginners",
    student: "student@educomm.test",
    paymentStatus: "free",
    progress: 65,
    enrollmentStatus: "active",
    enrolledDaysAgo: 10,
  },
  {
    courseTitle: "Complete React & Next.js Bootcamp",
    student: "student@educomm.test",
    paymentStatus: "paid",
    progress: 100,
    enrollmentStatus: "completed",
    paidMonthsAgo: 0,
    paidDay: 2,
  },
  {
    courseTitle: "UI/UX Design with Figma",
    student: "student@educomm.test",
    paymentStatus: "paid",
    progress: 100,
    enrollmentStatus: "completed",
    paidMonthsAgo: 1,
    paidDay: 14,
  },
  {
    courseTitle: "Spoken English for Everyday Life",
    student: "student@educomm.test",
    paymentStatus: "pending",
    progress: 0,
    enrollmentStatus: "active",
    enrolledDaysAgo: 4,
  },
  {
    courseTitle: "Python for Data Science",
    student: "student2@educomm.test",
    paymentStatus: "paid",
    progress: 25,
    enrollmentStatus: "active",
    paidMonthsAgo: 2,
    paidDay: 10,
  },
  {
    courseTitle: "Basic Mathematics for SSC Students",
    student: "student2@educomm.test",
    paymentStatus: "free",
    progress: 100,
    enrollmentStatus: "completed",
    enrolledDaysAgo: 18,
  },
  {
    courseTitle: "Digital Marketing & Social Media Growth",
    student: "student2@educomm.test",
    paymentStatus: "paid",
    progress: 0,
    enrollmentStatus: "active",
    paidMonthsAgo: 3,
    paidDay: 8,
  },
  {
    courseTitle: "IELTS Preparation: Reading & Writing",
    student: "student2@educomm.test",
    paymentStatus: "pending",
    progress: 0,
    enrollmentStatus: "active",
    enrolledDaysAgo: 2,
  },
];

const demoEmails = demoUsers.map((u) => u.email);
const demoSlugs = demoCourses.map((c) => slugify(c.title));

// ---------------------------------------------------------------------------
// Cleanup: remove only demo records (safe to re-run; never touches real data)
// ---------------------------------------------------------------------------
async function cleanDemo(db) {
  const usersCol = db.collection("users");
  const coursesCol = db.collection("courses");

  const demoUserDocs = await usersCol
    .find({ email: { $in: demoEmails } }, { projection: { _id: 1 } })
    .toArray();
  const demoUserIds = demoUserDocs.map((u) => u._id);

  // Courses seeded by demo instructors, plus any course using a demo slug
  // (covers a partially cleaned database).
  const demoCourseDocs = await coursesCol
    .find(
      { $or: [{ instructorId: { $in: demoUserIds } }, { slug: { $in: demoSlugs } }] },
      { projection: { _id: 1 } },
    )
    .toArray();
  const demoCourseIds = demoCourseDocs.map((c) => c._id);

  const [payments, enrollments, tokens, courses, users] = await Promise.all([
    db.collection("payments").deleteMany({
      $or: [
        { courseId: { $in: demoCourseIds } },
        { studentId: { $in: demoUserIds } },
        { transactionId: { $regex: "^demo_pi_" } },
      ],
    }),
    db.collection("enrollments").deleteMany({
      $or: [{ courseId: { $in: demoCourseIds } }, { studentId: { $in: demoUserIds } }],
    }),
    db.collection("refreshTokens").deleteMany({ userId: { $in: demoUserIds } }),
    coursesCol.deleteMany({ _id: { $in: demoCourseIds } }),
    usersCol.deleteMany({ _id: { $in: demoUserIds } }),
  ]);

  return {
    users: users.deletedCount,
    courses: courses.deletedCount,
    enrollments: enrollments.deletedCount,
    payments: payments.deletedCount,
    refreshTokens: tokens.deletedCount,
  };
}

// ---------------------------------------------------------------------------
// Seed
// ---------------------------------------------------------------------------
async function seedDemo(db) {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, BCRYPT_ROUNDS);

  // 1) Users
  const userDocs = demoUsers.map((u, index) => {
    const createdAt = daysAgo(160 - index * 4, 8);
    return {
      name: u.name,
      username: u.username,
      email: u.email,
      passwordHash,
      authProvider: "local",
      photoURL: u.photoURL ?? null,
      phone: u.phone ?? null,
      bio: u.bio ?? null,
      role: u.role,
      status: "active",
      createdAt,
      updatedAt: createdAt,
    };
  });
  const userResult = await db.collection("users").insertMany(userDocs);
  const usersByEmail = new Map(
    userDocs.map((u, index) => [u.email, { _id: userResult.insertedIds[index], ...u }]),
  );
  const admin = usersByEmail.get("admin@educomm.test");

  // 2) Courses
  const courseDocs = [];
  for (let index = 0; index < demoCourses.length; index += 1) {
    const c = demoCourses[index];
    const instructor = usersByEmail.get(c.instructor);
    const slug = await generateUniqueCourseSlug(db, c.title);
    const createdAt = daysAgo(100 + index * 3, 10);
    const doc = {
      title: c.title,
      description: c.description,
      thumbnail: c.thumbnail,
      category: c.category,
      level: c.level,
      language: c.language,
      price: c.price,
      totalSeats: c.totalSeats,
      availableSeats: c.totalSeats,
      enrolledCount: 0,
      totalLessons: c.totalLessons,
      ...(c.durationHours !== undefined
        ? { durationHours: c.durationHours }
        : { durationDays: c.durationDays }),
      slug,
      currency: "BDT",
      rating: 0,
      totalReviews: 0,
      instructorId: instructor._id,
      instructorName: instructor.name,
      instructorUsername: instructor.username,
      instructorEmail: instructor.email,
      status: c.status,
      deletedAt: null,
      createdAt,
      updatedAt: createdAt,
      ...(c.status === "published" || c.status === "rejected"
        ? {
            reviewedBy: admin._id,
            reviewedAt: new Date(createdAt.getTime() + 2 * DAY_MS),
          }
        : {}),
    };
    courseDocs.push(doc);
  }
  const courseResult = await db.collection("courses").insertMany(courseDocs);
  const coursesByTitle = new Map(
    courseDocs.map((c, index) => [c.title, { _id: courseResult.insertedIds[index], ...c }]),
  );

  // 3) Enrollments + payments
  const enrollmentDocs = [];
  const paymentDocs = [];
  const enrolledByCourse = new Map();

  for (let index = 0; index < demoEnrollments.length; index += 1) {
    const plan = demoEnrollments[index];
    const course = coursesByTitle.get(plan.courseTitle);
    const student = usersByEmail.get(plan.student);
    if (!course || !student) {
      throw new Error(`Seed plan references unknown course/student: ${plan.courseTitle}`);
    }

    let paidAt = null;
    let enrolledAt;
    if (plan.paymentStatus === "paid") {
      paidAt = monthDay(plan.paidMonthsAgo, plan.paidDay);
      enrolledAt = new Date(paidAt.getTime() - 2 * DAY_MS);
    } else {
      enrolledAt = daysAgo(plan.enrolledDaysAgo, 11);
    }
    const updatedAt =
      plan.enrollmentStatus === "completed"
        ? new Date(enrolledAt.getTime() + 5 * DAY_MS)
        : enrolledAt;

    const enrollmentDoc = {
      courseId: course._id,
      studentId: student._id,
      instructorId: course.instructorId,
      paymentStatus: plan.paymentStatus,
      enrollmentStatus: plan.enrollmentStatus,
      progress: plan.progress,
      enrolledAt,
      updatedAt,
    };
    enrollmentDocs.push(enrollmentDoc);

    if (plan.paymentStatus === "paid") {
      paymentDocs.push({
        // enrollmentId is filled in after insertMany below.
        _planIndex: index,
        courseId: course._id,
        studentId: student._id,
        instructorId: course.instructorId,
        amount: course.price,
        currency: "BDT",
        status: "completed",
        transactionId: `demo_pi_paid_${index + 1}`,
        createdAt: paidAt,
      });
    } else if (plan.paymentStatus === "pending") {
      paymentDocs.push({
        _planIndex: index,
        courseId: course._id,
        studentId: student._id,
        instructorId: course.instructorId,
        amount: course.price,
        currency: "BDT",
        status: "pending",
        transactionId: `demo_pi_pending_${index + 1}`,
        createdAt: enrolledAt,
      });
    }

    enrolledByCourse.set(plan.courseTitle, (enrolledByCourse.get(plan.courseTitle) ?? 0) + 1);
  }

  const enrollmentResult = await db.collection("enrollments").insertMany(enrollmentDocs);
  const enrollmentIds = enrollmentResult.insertedIds;

  const paymentResult = await db.collection("payments").insertMany(
    paymentDocs.map(({ _planIndex, ...doc }) => ({
      ...doc,
      enrollmentId: enrollmentIds[String(_planIndex)],
    })),
  );

  // 4) Keep seat counters consistent with the seeded enrollments.
  await Promise.all(
    [...enrolledByCourse.entries()].map(([title, count]) => {
      const course = coursesByTitle.get(title);
      return db.collection("courses").updateOne(
        { _id: course._id },
        { $set: { enrolledCount: count, availableSeats: course.totalSeats - count } },
      );
    }),
  );

  return {
    users: userResult.insertedCount,
    courses: courseResult.insertedCount,
    enrollments: enrollmentResult.insertedCount,
    payments: paymentResult.insertedCount,
  };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main() {
  const uri = process.env.MONGODB_URI;
  const dbName = process.env.DB_NAME || "educomm";
  if (!uri) {
    console.error("MONGODB_URI is missing in .env");
    process.exit(1);
  }

  const client = new MongoClient(uri, {
    serverApi: { version: "1", strict: true, deprecationErrors: true },
  });

  try {
    await client.connect();
    const db = client.db(dbName);

    const removed = await cleanDemo(db);
    console.log("Removed previous demo data:", removed);

    if (!CLEAN_ONLY) {
      const created = await seedDemo(db);
      console.log("Seeded demo data:", created);
    }

    const counts = {};
    for (const name of ["users", "courses", "enrollments", "payments", "refreshTokens"]) {
      counts[name] = await db.collection(name).countDocuments();
    }
    console.log("Database totals now:", counts);

    if (!CLEAN_ONLY) {
      console.log("\nDemo logins (password for all: %s)", DEMO_PASSWORD);
      for (const u of demoUsers) {
        console.log(`  ${u.role.padEnd(10)} ${u.email}`);
      }
      console.log("\nTip: run `npm run seed:clean` to delete the demo data when you are done.");
    }
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
