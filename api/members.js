// Family profiles for the signed-in user.
//   GET    /api/members           list
//   POST   /api/members           create
//   PUT    /api/members?id=<id>   update
//   DELETE /api/members?id=<id>   remove
import { ObjectId } from "mongodb";
import { getDb } from "./_lib/db.js";
import { HttpError, body, route } from "./_lib/http.js";
import { requireUserId } from "./_lib/session.js";
import {
  MAX_MEMBERS_PER_USER, newEmergencyToken, sanitizeMember, serializeMember,
} from "./_lib/members.js";

function objectId(value, what) {
  if (!ObjectId.isValid(value)) throw new HttpError(400, `Invalid ${what}.`);
  return new ObjectId(value);
}

export default route(["GET", "POST", "PUT", "DELETE"], async (req, res) => {
  const userId = objectId(requireUserId(req), "session");
  const db = await getDb();
  const members = db.collection("members");

  if (req.method === "GET") {
    const docs = await members.find({ userId }).sort({ createdAt: 1 }).toArray();
    res.status(200).json({ members: docs.map(serializeMember) });
    return;
  }

  if (req.method === "POST") {
    if ((await members.countDocuments({ userId })) >= MAX_MEMBERS_PER_USER) {
      throw new HttpError(400, `You can add up to ${MAX_MEMBERS_PER_USER} profiles.`);
    }
    const data = sanitizeMember(body(req));
    const now = new Date();
    const doc = { ...data, userId, token: newEmergencyToken(), createdAt: now, updatedAt: now };
    const r = await members.insertOne(doc);
    res.status(201).json({ member: serializeMember({ ...doc, _id: r.insertedId }) });
    return;
  }

  const _id = objectId(req.query?.id, "profile id");

  if (req.method === "PUT") {
    const data = sanitizeMember(body(req), { partial: true });
    const updated = await members.findOneAndUpdate(
      { _id, userId },
      { $set: { ...data, updatedAt: new Date() } },
      { returnDocument: "after" }
    );
    if (!updated) throw new HttpError(404, "Profile not found.");
    res.status(200).json({ member: serializeMember(updated) });
    return;
  }

  // DELETE
  const r = await members.deleteOne({ _id, userId });
  if (!r.deletedCount) throw new HttpError(404, "Profile not found.");
  res.status(200).json({ ok: true });
});
