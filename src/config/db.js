import { MongoClient, ServerApiVersion } from "mongodb";

let client;
let db;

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

  return db;
}

export function getDB() {
  if (!db) {
    throw new Error("Database not initialized. Call connectDB() first.");
  }
  return db;
}
