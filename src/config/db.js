import { MongoClient, ServerApiVersion } from "mongodb";

let client;
let db;

// Idempotent index setup, run once after connecting.
export async function createIndexes(database) {
  const users = database.collection("users");
  // email and username are TWO separate unique indexes (not compound).
  await users.createIndex({ email: 1 }, { unique: true });
  await users.createIndex({ username: 1 }, { unique: true });
  await users.createIndex({ role: 1 });
  await users.createIndex({ status: 1 });

  const courses = database.collection("courses");
  await courses.createIndex({ slug: 1 }, { unique: true });
  await courses.createIndex({ instructorId: 1 });
  await courses.createIndex({ category: 1 });
  await courses.createIndex({ status: 1 });

  const enrollments = database.collection("enrollments");
  await enrollments.createIndex({ courseId: 1, studentId: 1 }, { unique: true });
  await enrollments.createIndex({ studentId: 1 });
  await enrollments.createIndex({ courseId: 1 });

  const payments = database.collection("payments");
  await payments.createIndex({ studentId: 1 });
  await payments.createIndex({ courseId: 1 });
  await payments.createIndex({ transactionId: 1 });

  const refreshTokens = database.collection("refreshTokens");
  await refreshTokens.createIndex({ tokenHash: 1 }, { unique: true });
  await refreshTokens.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });

  console.log("MongoDB indexes ready");
}

export async function connectDB() {
  if (db) return db;

  const uri = process.env.MONGODB_URI;
  const dbName = process.env.DB_NAME || "educomm";

  if (!uri) {
    throw new Error("MONGODB_URI is missing in .env");
  }

  client = new MongoClient(uri, {
    serverApi: {
      version: ServerApiVersion.v1,
      strict: true,
      deprecationErrors: true,
    },
  });

  await client.connect();
  db = client.db(dbName);

  // Verify connection
  await db.command({ ping: 1 });
  console.log(`MongoDB connected to database: ${dbName}`);

  await createIndexes(db);

  return db;
}

export function getDB() {
  if (!db) {
    throw new Error("Database not initialized. Call connectDB() first.");
  }
  return db;
}
