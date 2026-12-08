// MongoDB connection, cached across warm serverless invocations.
import { MongoClient } from "mongodb";

const cache = (globalThis.__mediVaultMongo ||= {
  client: null,
  promise: null,
  indexed: false,
});

export async function getDb() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    const err = new Error(
      "MONGODB_URI is not set. Add it in your environment variables (see .env.example)."
    );
    err.status = 500;
    throw err;
  }

  if (!cache.promise) {
    cache.client = new MongoClient(uri, { maxPoolSize: 5 });
    cache.promise = cache.client.connect().catch((e) => {
      cache.promise = null;
      cache.client = null;
      throw e;
    });
  }
  await cache.promise;

  const db = cache.client.db(process.env.MONGODB_DB || "medivault");

  if (!cache.indexed) {
    await Promise.all([
      db.collection("users").createIndex({ email: 1 }, { unique: true }),
      db.collection("members").createIndex({ token: 1 }, { unique: true }),
      db.collection("members").createIndex({ userId: 1 }),
    ]);
    cache.indexed = true;
  }
  return db;
}
