// Cookie-based session: a signed JWT in an HttpOnly cookie (not readable by
// page JavaScript, so an XSS bug can't steal it).
import jwt from "jsonwebtoken";
import { HttpError, parseCookies } from "./http.js";

const COOKIE = "mv_session";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

export function secret() {
  const s = process.env.JWT_SECRET;
  if (!s || s.length < 32) {
    throw new HttpError(
      500,
      "JWT_SECRET is missing or too short (use at least 32 random characters)."
    );
  }
  return s;
}

function cookieString(value, maxAge) {
  const parts = [
    `${COOKIE}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAge}`,
  ];
  if (process.env.VERCEL || process.env.NODE_ENV === "production") parts.push("Secure");
  return parts.join("; ");
}

export function startSession(res, userId) {
  const token = jwt.sign({ sub: String(userId) }, secret(), {
    expiresIn: MAX_AGE_SECONDS,
  });
  res.setHeader("Set-Cookie", cookieString(token, MAX_AGE_SECONDS));
}

export function endSession(res) {
  res.setHeader("Set-Cookie", cookieString("", 0));
}

// Returns the user id string, or null when there is no valid session.
export function currentUserId(req) {
  const token = parseCookies(req)[COOKIE];
  if (!token) return null;
  try {
    return jwt.verify(token, secret()).sub || null;
  } catch (e) {
    if (e instanceof HttpError) throw e;
    return null;
  }
}

export function requireUserId(req) {
  const id = currentUserId(req);
  if (!id) throw new HttpError(401, "Please sign in.");
  return id;
}
