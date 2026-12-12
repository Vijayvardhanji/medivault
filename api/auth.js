// POST /api/auth?action=signup | login | logout     GET /api/auth?action=me
import bcrypt from "bcryptjs";
import { ObjectId } from "mongodb";
import { getDb } from "./_lib/db.js";
import { HttpError, body, route } from "./_lib/http.js";
import { startSession, endSession, currentUserId } from "./_lib/session.js";
import { newEmergencyToken, sanitizeMember, serializeMember } from "./_lib/members.js";
import { checkEmailProof, sendVerificationCode, verifyCode } from "./_lib/emailverify.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 8;
const MAX_FAILED = 5;
const LOCK_MS = 15 * 60 * 1000;
// Compared against when the email is unknown, so "no such user" and
// "wrong password" take about the same time.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);

function publicUser(user) {
  return { fullName: user.fullName, email: user.email, phone: user.phone };
}

async function accountPayload(db, user) {
  const members = await db
    .collection("members")
    .find({ userId: user._id })
    .sort({ createdAt: 1 })
    .toArray();
  return { ...publicUser(user), members: members.map(serializeMember) };
}

async function signup(req, res, db) {
  const b = body(req);
  const fullName = String(b.fullName ?? "").trim().slice(0, 100);
  const email = String(b.email ?? "").trim().toLowerCase().slice(0, 200);
  const phone = String(b.phone ?? "").trim().slice(0, 20);
  const password = String(b.password ?? "");

  if (!fullName) throw new HttpError(400, "Enter your full name.");
  if (!EMAIL_RE.test(email)) throw new HttpError(400, "Enter a valid email address.");
  if (phone.length < 7) throw new HttpError(400, "Enter a valid phone number.");
  if (password.length < MIN_PASSWORD || password.length > 200) {
    throw new HttpError(400, `Password must be at least ${MIN_PASSWORD} characters.`);
  }

  // The email must have been verified with a code first (see send-code / verify-code).
  checkEmailProof(b.emailProof, email);

  const self = sanitizeMember({ ...b.member, name: fullName, relation: "Self" });
  const passwordHash = await bcrypt.hash(password, 10);
  const now = new Date();

  let user;
  try {
    const r = await db.collection("users").insertOne({
      fullName, email, phone, passwordHash,
      emailVerified: true, emailVerifiedAt: now,
      failedLogins: 0, lockUntil: null, createdAt: now,
    });
    user = { _id: r.insertedId, fullName, email, phone };
  } catch (e) {
    if (e.code === 11000) throw new HttpError(409, "An account with this email already exists. Sign in instead.");
    throw e;
  }

  await db.collection("members").insertOne({
    ...self, userId: user._id, token: newEmergencyToken(), createdAt: now, updatedAt: now,
  });

  startSession(res, user._id);
  res.status(201).json(await accountPayload(db, user));
}

async function login(req, res, db) {
  const b = body(req);
  const email = String(b.email ?? "").trim().toLowerCase();
  const password = String(b.password ?? "");
  const users = db.collection("users");
  const user = EMAIL_RE.test(email) ? await users.findOne({ email }) : null;

  if (user?.lockUntil && user.lockUntil > new Date()) {
    throw new HttpError(429, "Too many failed attempts. Try again in a few minutes.");
  }

  const ok = await bcrypt.compare(password, user?.passwordHash || DUMMY_HASH);
  if (!user || !ok) {
    if (user) {
      const failed = (user.failedLogins || 0) + 1;
      await users.updateOne(
        { _id: user._id },
        { $set: failed >= MAX_FAILED
            ? { failedLogins: 0, lockUntil: new Date(Date.now() + LOCK_MS) }
            : { failedLogins: failed } }
      );
    }
    throw new HttpError(401, "Email or password is incorrect.");
  }

  if (user.failedLogins || user.lockUntil) {
    await users.updateOne({ _id: user._id }, { $set: { failedLogins: 0, lockUntil: null } });
  }
  startSession(res, user._id);
  res.status(200).json(await accountPayload(db, user));
}

async function me(req, res, db) {
  const id = currentUserId(req);
  if (!id || !ObjectId.isValid(id)) {
    res.status(200).json({ account: null });
    return;
  }
  const user = await db.collection("users").findOne({ _id: new ObjectId(id) });
  if (!user) {
    endSession(res);
    res.status(200).json({ account: null });
    return;
  }
  res.status(200).json({ account: await accountPayload(db, user) });
}

export default route(["GET", "POST"], async (req, res) => {
  const action = String(req.query?.action || "");

  if (action === "logout") {
    if (req.method !== "POST") throw new HttpError(405, "Method not allowed");
    endSession(res);
    res.status(200).json({ ok: true });
    return;
  }

  const db = await getDb();
  if (action === "me" && req.method === "GET") return me(req, res, db);
  if (action === "send-code" && req.method === "POST") {
    res.status(200).json(await sendVerificationCode(req, body(req).email));
    return;
  }
  if (action === "verify-code" && req.method === "POST") {
    const b = body(req);
    res.status(200).json(await verifyCode(b.email, b.code));
    return;
  }
  if (action === "signup" && req.method === "POST") return signup(req, res, db);
  if (action === "login" && req.method === "POST") return login(req, res, db);
  throw new HttpError(404, "Unknown action.");
});
