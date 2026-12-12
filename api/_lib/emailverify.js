// Email ownership check used during signup.
//
//   1. send-code   → emails a 6-digit code (stored only as an HMAC hash)
//   2. verify-code → returns a short-lived signed "proof" that this email was verified
//   3. signup      → must include that proof, so no account exists for an unverified email
//
// Abuse limits: 60 s between sends, 5 wrong guesses per code, 10 min code life,
// plus daily caps per email, per IP and overall (see limits.js).
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { getDb } from "./db.js";
import { HttpError } from "./http.js";
import { secret } from "./session.js";
import { clientIp, consume, hashId } from "./limits.js";
import { sendMail, verificationEmail } from "./mailer.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CODE_TTL_MS = 10 * 60 * 1000;
const RESEND_GAP_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;
const PROOF_TTL = "30m";

const PER_EMAIL_DAILY = 5;
// Generous, because a whole campus or hostel can share one public IP.
const PER_IP_DAILY = 30;
// Keep this under your mail provider's daily sending limit.
const GLOBAL_DAILY = Number(process.env.MAIL_DAILY_LIMIT) || 250;

const state = (globalThis.__mediVaultEmailCodes ||= { indexed: false });

const normalizeEmail = (v) => String(v ?? "").trim().toLowerCase().slice(0, 200);

function hashCode(email, code) {
  return crypto.createHmac("sha256", secret()).update(`${email}:${code}`).digest("hex");
}

function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

async function codesCollection() {
  const db = await getDb();
  const col = db.collection("email_codes");
  if (!state.indexed) {
    await col.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
    state.indexed = true;
  }
  return { db, col };
}

export async function sendVerificationCode(req, rawEmail) {
  const email = normalizeEmail(rawEmail);
  if (!EMAIL_RE.test(email)) throw new HttpError(400, "Enter a valid email address.");

  const { db, col } = await codesCollection();

  if (await db.collection("users").findOne({ email }, { projection: { _id: 1 } })) {
    throw new HttpError(409, "An account with this email already exists. Sign in instead.");
  }

  const now = Date.now();
  const existing = await col.findOne({ _id: email });
  if (existing?.lastSentAt) {
    const sinceMs = now - new Date(existing.lastSentAt).getTime();
    if (sinceMs < RESEND_GAP_MS) {
      const wait = Math.ceil((RESEND_GAP_MS - sinceMs) / 1000);
      throw new HttpError(429, `Please wait ${wait} seconds before requesting another code.`);
    }
  }

  await consume("mail-email", hashId(email), PER_EMAIL_DAILY,
    "Too many codes requested for this email today. Please try again tomorrow.");
  await consume("mail-ip", hashId(clientIp(req)), PER_IP_DAILY,
    "Too many codes requested from this network today. Please try again tomorrow.");
  await consume("mail-global", "all", GLOBAL_DAILY,
    "Email verification is at its daily capacity. Please try again tomorrow.");

  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
  await col.updateOne(
    { _id: email },
    {
      $set: {
        codeHash: hashCode(email, code),
        expiresAt: new Date(now + CODE_TTL_MS),
        lastSentAt: new Date(now),
        attempts: 0,
      },
    },
    { upsert: true }
  );

  try {
    await sendMail({ to: email, ...verificationEmail(code) });
  } catch (e) {
    await col.deleteOne({ _id: email }); // nothing was delivered, so don't make them wait 60 s
    throw e;
  }
  return { ok: true, cooldownSeconds: RESEND_GAP_MS / 1000 };
}

export async function verifyCode(rawEmail, rawCode) {
  const email = normalizeEmail(rawEmail);
  const code = String(rawCode ?? "").trim();
  if (!EMAIL_RE.test(email) || !/^\d{6}$/.test(code)) {
    throw new HttpError(400, "Enter the 6-digit code from your email.");
  }

  const { col } = await codesCollection();

  // Count the attempt first, atomically, so parallel guesses can't beat the limit.
  const doc = await col.findOneAndUpdate({ _id: email }, { $inc: { attempts: 1 } }, { returnDocument: "after" });
  if (!doc || new Date(doc.expiresAt).getTime() < Date.now()) {
    if (doc) await col.deleteOne({ _id: email });
    throw new HttpError(400, "That code has expired. Request a new one.");
  }
  if (doc.attempts > MAX_ATTEMPTS) {
    await col.deleteOne({ _id: email });
    throw new HttpError(429, "Too many wrong attempts. Request a new code.");
  }

  if (!safeEqual(doc.codeHash, hashCode(email, code))) {
    const left = MAX_ATTEMPTS - doc.attempts;
    if (left <= 0) {
      await col.deleteOne({ _id: email });
      throw new HttpError(400, "Incorrect code. Request a new one.");
    }
    throw new HttpError(400, `Incorrect code. ${left} attempt${left === 1 ? "" : "s"} left.`);
  }

  await col.deleteOne({ _id: email }); // a code works once
  const proof = jwt.sign({ purpose: "email-proof", email }, secret(), { expiresIn: PROOF_TTL });
  return { proof };
}

// Throws unless `proof` is a valid, unexpired proof for exactly this email.
export function checkEmailProof(proof, email) {
  try {
    const p = jwt.verify(String(proof ?? ""), secret());
    if (p.purpose === "email-proof" && p.email === email) return;
  } catch (e) {
    if (e instanceof HttpError) throw e;
  }
  throw new HttpError(400, "Please verify your email address again.");
}
