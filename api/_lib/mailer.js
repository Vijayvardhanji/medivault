// Sends transactional email through a provider's HTTPS API (no extra npm
// packages needed). Supported providers, chosen with MAIL_PROVIDER:
//   brevo  (default) https://www.brevo.com  — verify a single sender email, no domain needed
//   resend           https://resend.com     — needs a verified domain to email other people
import { HttpError } from "./http.js";

function config() {
  const provider = (process.env.MAIL_PROVIDER || "brevo").toLowerCase();
  const apiKey = process.env.MAIL_API_KEY;
  const fromEmail = process.env.MAIL_FROM_EMAIL;
  const fromName = process.env.MAIL_FROM_NAME || "MediVault";
  if (!apiKey || !fromEmail) {
    throw new HttpError(
      500,
      "Email sending isn't configured on this deployment. Set MAIL_API_KEY and MAIL_FROM_EMAIL in the environment variables (see .env.example)."
    );
  }
  if (provider !== "brevo" && provider !== "resend") {
    throw new HttpError(500, `Unknown MAIL_PROVIDER "${provider}". Use "brevo" or "resend".`);
  }
  return { provider, apiKey, fromEmail, fromName };
}

export async function sendMail({ to, subject, text, html }) {
  const { provider, apiKey, fromEmail, fromName } = config();

  const request =
    provider === "brevo"
      ? {
          url: "https://api.brevo.com/v3/smtp/email",
          headers: { "api-key": apiKey, accept: "application/json", "content-type": "application/json" },
          payload: {
            sender: { name: fromName, email: fromEmail },
            to: [{ email: to }],
            subject,
            textContent: text,
            htmlContent: html,
          },
        }
      : {
          url: "https://api.resend.com/emails",
          headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
          payload: { from: `${fromName} <${fromEmail}>`, to: [to], subject, text, html },
        };

  let apiRes;
  try {
    apiRes = await fetch(request.url, {
      method: "POST",
      headers: request.headers,
      body: JSON.stringify(request.payload),
      signal: AbortSignal.timeout(10000),
    });
  } catch (e) {
    console.error(`Mail (${provider}) request failed:`, e?.message || e);
    throw new HttpError(502, "Couldn't send the email right now. Please try again in a minute.");
  }

  if (!apiRes.ok) {
    const detail = await apiRes.text().catch(() => "");
    console.error(`Mail (${provider}) error ${apiRes.status}: ${detail.slice(0, 500)}`);
    throw new HttpError(502, "Couldn't send the email right now. Please try again in a minute.");
  }
}

export function verificationEmail(code) {
  const text =
    `Your MediVault verification code is ${code}.\n\n` +
    `It expires in 10 minutes. If you didn't try to create a MediVault account, you can ignore this email.`;
  const html =
    `<div style="font-family:Arial,Helvetica,sans-serif;max-width:420px;margin:0 auto;padding:24px;color:#1b2b34">` +
    `<h2 style="margin:0 0 12px">Verify your email</h2>` +
    `<p style="margin:0 0 16px">Use this code to finish creating your MediVault account:</p>` +
    `<div style="font-size:32px;letter-spacing:8px;font-weight:700;padding:14px 18px;background:#eef6f6;border-radius:10px;text-align:center">${code}</div>` +
    `<p style="margin:16px 0 0;color:#5b6b73;font-size:13px">This code expires in 10 minutes. If you didn't try to create a MediVault account, you can safely ignore this email.</p>` +
    `</div>`;
  return { subject: `${code} is your MediVault verification code`, text, html };
}
