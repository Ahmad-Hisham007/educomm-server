import { MongoClient, ServerApiVersion } from "mongodb";

let client;
let db;
let connectingPromise;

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
  // Reuse the in-flight connection when several requests arrive during a cold
  // start (one Vercel instance can serve concurrent requests).
  if (connectingPromise) return connectingPromise;

  const uri = process.env.MONGODB_URI;
  const dbName = process.env.DB_NAME || "educomm";

  if (!uri) {
    throw new Error("MONGODB_URI is missing in .env");
  }

  connectingPromise = (async () => {
    client = new MongoClient(uri, {
      serverApi: {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true,
      },
      // Keep each serverless instance's pool small so an Atlas shared cluster
      // is not overwhelmed when Vercel scales out.
      maxPoolSize: 10,
    });

    await client.connect();
    const database = client.db(dbName);

    // Verify connection before exposing the db handle.
    await database.command({ ping: 1 });
    console.log(`MongoDB connected to database: ${dbName}`);

    await createIndexes(database);

    db = database;
    return db;
  })();

  try {
    return await connectingPromise;
  } catch (error) {
    // Reset so the next request can retry after a transient failure.
    await client?.close().catch(() => {});
    client = undefined;
    connectingPromise = undefined;
    throw error;
  }
}

export function getDB() {
  if (!db) {
    throw new Error("Database not initialized. Call connectDB() first.");
  }
  return db;
}
