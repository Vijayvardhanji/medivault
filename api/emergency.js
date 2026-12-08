// Public, no-login lookup used when someone scans the QR:
//   GET /api/emergency?token=<token>
// Returns only what a first responder needs (no ids, no account details).
import { getDb } from "./_lib/db.js";
import { HttpError, route } from "./_lib/http.js";
import { serializePublicMember } from "./_lib/members.js";

const TOKEN_RE = /^[a-z0-9]{16,64}$/i;

export default route(["GET"], async (req, res) => {
  const token = String(req.query?.token || "");
  if (!TOKEN_RE.test(token)) throw new HttpError(404, "Emergency ID not found.");

  const db = await getDb();
  const doc = await db.collection("members").findOne({ token });
  if (!doc) throw new HttpError(404, "Emergency ID not found.");

  res.status(200).json({ member: serializePublicMember(doc) });
});
