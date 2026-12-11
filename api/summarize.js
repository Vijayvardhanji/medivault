// Vercel serverless function (Node.js runtime).
// Keeps the Gemini API key on the server — never expose it in
// client-side code. Set GEMINI_API_KEY in your Vercel project's
// Environment Variables, then redeploy.
// Get a free key from https://aistudio.google.com/apikey
//
// Abuse protection (this endpoint spends real API quota):
//   - signed-in users:  USER_DAILY_LIMIT summaries per day
//   - not signed in:    ANON_DAILY_LIMIT per IP per day (needed because the
//                       signup wizard summarizes a report before the account exists)
//   - everyone:         GLOBAL_DAILY_LIMIT summaries per day as a hard ceiling
//   - uploads are size- and type-checked, and Gemini is retried at most once
import { HttpError, body, route } from "./_lib/http.js";
import { currentUserId } from "./_lib/session.js";
import { clientIp, consume, hashId } from "./_lib/limits.js";

const USER_DAILY_LIMIT = 10;
const ANON_DAILY_LIMIT = 3;
const GLOBAL_DAILY_LIMIT = 200;

// Base64 characters. ~4,000,000 chars is about a 3 MB file and stays under
// Vercel's ~4.5 MB request body limit.
const MAX_BASE64_CHARS = 4_000_000;
const ALLOWED_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
]);

const MODEL = "gemini-3.8-flash";

const PROMPT = `You are the AI layer of MediVault, an emergency medical identity app. You are given an uploaded medical report belonging to the account holder.

Write a short emergency summary a first responder could read in seconds: any diagnosed conditions or past illnesses, allergies, and current medications relevant to emergency care.

Return ONLY plain text, no headings or markdown, in this exact shape:
- 2 to 4 short lines of summary
- then, on its own final line, exactly: For clinician verification — not a diagnosis.`;

// Gemini sometimes returns a transient 503 ("model overloaded"). Retry once
// after a short pause. A 429 means quota is exhausted, so retrying only costs more.
async function callGemini(apiKey, mediaType, data) {
  const maxAttempts = 2;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const apiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          contents: [
            {
              parts: [{ inline_data: { mime_type: mediaType, data } }, { text: PROMPT }],
            },
          ],
          generationConfig: { maxOutputTokens: 400 },
        }),
      }
    );

    if (apiRes.ok) return apiRes;

    const detail = await apiRes.text();
    console.error(`Gemini error ${apiRes.status} (attempt ${attempt}): ${detail.slice(0, 500)}`);

    if (apiRes.status === 503 && attempt < maxAttempts) {
      await new Promise((r) => setTimeout(r, 1000));
      continue;
    }
    if (apiRes.status === 429 || apiRes.status === 503) {
      throw new HttpError(503, "The AI service is busy right now. Please try again in a few minutes.");
    }
    throw new HttpError(502, "Couldn't generate a summary for this file. Try a clearer PDF or photo.");
  }
}

export default route(["POST"], async (req, res) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new HttpError(
      500,
      "GEMINI_API_KEY is not set on this deployment. Add it in Vercel → Project → Settings → Environment Variables, then redeploy."
    );
  }

  // Cheap input checks first, so bad requests never use up anyone's quota.
  const { data, mediaType } = body(req);
  if (typeof data !== "string" || !data || typeof mediaType !== "string" || !mediaType) {
    throw new HttpError(400, "Missing file data or mediaType.");
  }
  if (!ALLOWED_TYPES.has(mediaType)) {
    throw new HttpError(400, "Unsupported file type. Upload a PDF or a JPG, PNG or WebP image.");
  }
  if (data.length > MAX_BASE64_CHARS) {
    throw new HttpError(413, "That file is too large. Please upload one under 3 MB.");
  }

  // Limits: per signed-in user, or per IP for the signup wizard.
  const userId = currentUserId(req);
  if (userId) {
    await consume(
      "ai-user", userId, USER_DAILY_LIMIT,
      "You've reached today's limit for AI summaries. Please try again tomorrow."
    );
  } else {
    await consume(
      "ai-ip", hashId(clientIp(req)), ANON_DAILY_LIMIT,
      "Daily limit for AI summaries reached. Create your account and try again tomorrow."
    );
  }
  await consume(
    "ai-global", "all", GLOBAL_DAILY_LIMIT,
    "The AI summary service has reached its daily capacity. Please try again tomorrow."
  );

  const apiRes = await callGemini(apiKey, mediaType, data);
  const json = await apiRes.json();
  const summary = (json.candidates?.[0]?.content?.parts || [])
    .map((part) => part.text || "")
    .join("\n")
    .trim();

  if (!summary) {
    throw new HttpError(502, "The AI returned an empty summary. Try another file.");
  }

  res.status(200).json({ summary });
});
