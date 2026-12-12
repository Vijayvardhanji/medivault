// Daily usage limits, stored in MongoDB so they hold across serverless
// instances (in-memory counters do not, because each request may land on a
// different instance).
//
// One document per (scope, id, day): { _id: "ai:user:<id>:2026-12-11", count }.
// A TTL index removes old counters automatically.
import crypto from "node:crypto";
import { getDb } from "./db.js";
import { HttpError } from "./http.js";

const state = (globalThis.__mediVaultLimits ||= { indexed: false });

const today = () => new Date().toISOString().slice(0, 10);

// Vercel sets the first x-forwarded-for entry to the real client address.
export function clientIp(req) {
  const fwd = String(req.headers["x-forwarded-for"] || "");
  return fwd.split(",")[0].trim() || req.socket?.remoteAddress || "unknown";
}

// Store a salted hash instead of the raw IP address.
export function hashId(value) {
  return crypto
    .createHash("sha256")
    .update(`${process.env.JWT_SECRET || ""}:${value}`)
    .digest("hex")
    .slice(0, 32);
}

async function bump(col, key) {
  const run = () =>
    col.findOneAndUpdate(
      { _id: key },
      {
        $inc: { count: 1 },
        $setOnInsert: { expiresAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000) },
      },
      { upsert: true, returnDocument: "after" }
    );
  try {
    return await run();
  } catch (e) {
    // Two first-ever requests can race on the upsert; the second one just retries.
    if (e?.code === 11000) return run();
    throw e;
  }
}

// Counts one use against `limit` for today. Throws HTTP 429 once exceeded.
// Rejected requests are counted too, so hammering the endpoint does not help.
export async function consume(scope, id, limit, message) {
  const db = await getDb();
  const col = db.collection("usage");

  if (!state.indexed) {
    await col.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
    state.indexed = true;
  }

  const doc = await bump(col, `${scope}:${id}:${today()}`);
  if (doc && doc.count > limit) {
    throw new HttpError(429, message || "Daily limit reached. Please try again tomorrow.");
  }
}
