// Validation + shaping for member (family profile) documents.
import crypto from "node:crypto";
import { HttpError } from "./http.js";

export const BLOOD_GROUPS = ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"];
export const GENDERS = ["Female", "Male", "Other"];
export const MAX_MEMBERS_PER_USER = 20;

// 24 hex chars = 96 bits from a CSPRNG. Alphanumeric, so it still matches the
// /emergency/<token> route pattern used by the SPA.
export function newEmergencyToken() {
  return crypto.randomBytes(12).toString("hex");
}

const clean = (v, max) => String(v ?? "").trim().slice(0, max);

function cleanList(v, max = 12, itemMax = 80) {
  if (!Array.isArray(v)) return [];
  return v.map((x) => clean(x, itemMax)).filter(Boolean).slice(0, max);
}

// Turns untrusted input into a safe member document body.
// `partial` = only validate/return fields that were actually sent (for PUT).
export function sanitizeMember(input, { partial = false } = {}) {
  if (!input || typeof input !== "object") throw new HttpError(400, "Member data is required.");
  const out = {};
  const has = (k) => Object.prototype.hasOwnProperty.call(input, k);

  if (!partial || has("name")) {
    out.name = clean(input.name, 100);
    if (!out.name) throw new HttpError(400, "Name is required.");
  }
  if (!partial || has("relation")) {
    out.relation = clean(input.relation, 50) || "Self";
  }
  if (!partial || has("age")) {
    out.age = clean(input.age, 3) || "—";
  }
  if (!partial || has("gender")) {
    out.gender = GENDERS.includes(input.gender) ? input.gender : "Other";
  }
  if (!partial || has("bloodGroup")) {
    if (!BLOOD_GROUPS.includes(input.bloodGroup)) {
      throw new HttpError(400, "Choose a valid blood group.");
    }
    out.bloodGroup = input.bloodGroup;
  }
  if (!partial || has("allergies")) {
    const l = cleanList(input.allergies);
    out.allergies = l.length ? l : ["None reported"];
  }
  if (!partial || has("conditions")) {
    const l = cleanList(input.conditions);
    out.conditions = l.length ? l : ["None reported"];
  }
  if (!partial || has("medications")) {
    const l = cleanList(input.medications);
    out.medications = l.length ? l : ["None"];
  }
  if (!partial || has("contacts")) {
    const contacts = Array.isArray(input.contacts) ? input.contacts : [];
    out.contacts = contacts
      .map((c) => ({ name: clean(c?.name, 100), phone: clean(c?.phone, 20) }))
      .filter((c) => c.name)
      .slice(0, 3);
  }
  if (has("aiSummary")) {
    out.aiSummary = input.aiSummary == null ? null : clean(input.aiSummary, 1500) || null;
  }
  return out;
}

// Everything the owner sees.
export function serializeMember(doc) {
  return {
    id: String(doc._id),
    name: doc.name,
    relation: doc.relation,
    age: doc.age,
    gender: doc.gender,
    bloodGroup: doc.bloodGroup,
    allergies: doc.allergies,
    conditions: doc.conditions,
    medications: doc.medications,
    contacts: doc.contacts,
    token: doc.token,
    aiSummary: doc.aiSummary ?? null,
  };
}

// What a stranger scanning the QR may see: no id, no owner info, no other members.
export function serializePublicMember(doc) {
  return {
    name: doc.name,
    age: doc.age,
    gender: doc.gender,
    bloodGroup: doc.bloodGroup,
    allergies: doc.allergies,
    conditions: doc.conditions,
    medications: doc.medications,
    contacts: doc.contacts,
    aiSummary: doc.aiSummary ?? null,
  };
}
