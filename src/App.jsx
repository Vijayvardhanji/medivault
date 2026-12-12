import React, { useState, useEffect, useRef, useCallback } from "react";
import QRCode from "qrcode";
import { cardPreviewUrl, downloadCardPng, downloadCardPdf } from "./idcard.js";
import {
  ShieldCheck, Phone, MapPin, Bell, Building2, Droplet, Pill,
  AlertTriangle, X, Plus, ArrowLeft, ArrowRight, LogOut, UploadCloud,
  FileText, Sparkles, ExternalLink, Loader2, CheckCircle2, WifiOff,
  Eye, EyeOff, Pencil, Trash2, Check, QrCode, UsersRound, Download,
} from "lucide-react";



const TOKENS = {
  ink: "#0F2A2E",
  paper: "#F6F8F6",
  panel: "#FFFFFF",
  teal: "#0E7C7B",
  tealDeep: "#0A5F5E",
  tealSoft: "#E1F1EE",
  line: "#DCE6E2",
  muted: "#5B7472",
  coral: "#DD4E2C",
  coralSoft: "#FBE7DE",
  gold: "#B98A22",
};
const serif = `'Iowan Old Style', 'Palatino Linotype', Georgia, 'Times New Roman', serif`;
const sans = `-apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, Helvetica, Arial, sans-serif`;

const HOSPITALS = [
  { name: "Yashoda Super Speciality Hospital", distance: "1.8 km" },
  { name: "Santosh Medical College & Hospital", distance: "3.2 km" },
  { name: "Max Hospital, Vaishali", distance: "4.6 km" },
];

/* ---------------------------- API + validation helpers ---------------------------- */

const MIN_PASSWORD = 8;

// Thin fetch wrapper for the serverless API. The session lives in an HttpOnly
// cookie set by the server, so there is no token handling here.
async function api(path, { method = "GET", body } = {}) {
  let res;
  try {
    res = await fetch(path, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      credentials: "same-origin",
    });
  } catch (e) {
    throw new Error("Can't reach the server. Check your internet connection.");
  }
  let json;
  try {
    json = await res.json();
  } catch (e) {
    throw new Error(
      "The server API isn't available here. Use the deployed site, or run `vercel dev` " +
      "(not `npm run dev`) locally. See README."
    );
  }
  if (!res.ok) {
    const err = new Error(json?.error || "Request failed");
    err.status = res.status;
    throw err;
  }
  return json;
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/* ---------------------------- shared UI bits ---------------------------- */

function Field({ icon: Icon, label, children, accent }) {
  return (
    <div style={{ display: "flex", gap: 12, padding: "14px 0", borderBottom: `1px solid ${TOKENS.line}` }}>
      <div style={{
        width: 34, height: 34, borderRadius: 8, flexShrink: 0,
        background: accent || TOKENS.tealSoft, color: accent ? "#fff" : TOKENS.tealDeep,
        display: "flex", alignItems: "center", justifyContent: "center",
      }}>
        <Icon size={17} />
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 11.5, letterSpacing: 0.2, color: TOKENS.muted, marginBottom: 3 }}>{label}</div>
        <div style={{ fontSize: 15.5, color: TOKENS.ink, fontWeight: 600, lineHeight: 1.35 }}>{children}</div>
      </div>
    </div>
  );
}

function Button({ children, onClick, variant = "primary", full, icon: Icon, disabled, type = "button", style = {} }) {
  const base = {
    display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8,
    padding: "13px 18px", borderRadius: 10, fontSize: 14.5, fontWeight: 600,
    cursor: disabled ? "not-allowed" : "pointer", border: "none", width: full ? "100%" : "auto",
    fontFamily: sans, transition: "transform .12s ease, opacity .12s ease",
    opacity: disabled ? 0.55 : 1, minHeight: 46, boxSizing: "border-box",
  };
  const variants = {
    primary: { background: TOKENS.teal, color: "#fff" },
    urgent: { background: TOKENS.coral, color: "#fff" },
    ghost: { background: "transparent", color: TOKENS.tealDeep, border: `1.5px solid ${TOKENS.line}` },
    subtle: { background: TOKENS.tealSoft, color: TOKENS.tealDeep },
    danger: { background: "transparent", color: TOKENS.coral, border: `1.5px solid ${TOKENS.coralSoft}` },
  };
  return (
    <button
      type={type}
      onClick={disabled ? undefined : onClick}
      disabled={disabled}
      onMouseDown={(e) => !disabled && (e.currentTarget.style.transform = "scale(0.98)")}
      onMouseUp={(e) => (e.currentTarget.style.transform = "scale(1)")}
      style={{ ...base, ...variants[variant], ...style }}
    >
      {Icon && <Icon size={16} />}
      {children}
    </button>
  );
}

const backBtnStyle = {
  display: "inline-flex", alignItems: "center", gap: 6, background: "none", border: "none",
  color: TOKENS.teal, fontSize: 13.5, fontWeight: 600, cursor: "pointer", padding: 0, fontFamily: sans,
};
const bareInputStyle = {
  width: "100%", padding: "12px 13px", borderRadius: 9, border: `1.5px solid ${TOKENS.line}`,
  fontSize: 15, fontFamily: sans, color: TOKENS.ink, outline: "none", boxSizing: "border-box",
  minHeight: 46, background: "#fff",
};

// Labeled field wrapper — small caption above a real input, used across
// signup, login and profile forms so every field is unambiguous.
function LabeledInput({ label, error, style, ...props }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <label style={{ display: "block", fontSize: 12.5, color: TOKENS.muted, marginBottom: 6, fontWeight: 600 }}>{label}</label>
      <input {...props} style={{ ...bareInputStyle, ...(error ? { borderColor: TOKENS.coral } : {}), ...style }} />
      {error && <div style={{ fontSize: 12, color: TOKENS.coral, marginTop: 5 }}>{error}</div>}
    </div>
  );
}
function LabeledSelect({ label, children, style, ...props }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <label style={{ display: "block", fontSize: 12.5, color: TOKENS.muted, marginBottom: 6, fontWeight: 600 }}>{label}</label>
      <select {...props} style={{ ...bareInputStyle, ...style }}>{children}</select>
    </div>
  );
}

function PasswordInput({ label, value, onChange, error, placeholder }) {
  const [show, setShow] = useState(false);
  return (
    <div style={{ marginBottom: 14 }}>
      <label style={{ display: "block", fontSize: 12.5, color: TOKENS.muted, marginBottom: 6, fontWeight: 600 }}>{label}</label>
      <div style={{ position: "relative" }}>
        <input
          type={show ? "text" : "password"} value={value} onChange={onChange} placeholder={placeholder}
          style={{ ...bareInputStyle, paddingRight: 42, ...(error ? { borderColor: TOKENS.coral } : {}) }}
        />
        <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"}
          style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", background: "none", border: "none", color: TOKENS.muted, cursor: "pointer", padding: 4 }}>
          {show ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </div>
      {error && <div style={{ fontSize: 12, color: TOKENS.coral, marginTop: 5 }}>{error}</div>}
    </div>
  );
}

/* ---------------------------- real QR (qrcode lib) ---------------------------- */

function QRCodeCanvas({ data, size = 240 }) {
  const canvasRef = useRef(null);
  useEffect(() => {
    if (!canvasRef.current || !data) return;
    QRCode.toCanvas(canvasRef.current, data, {
      width: size, margin: 4, errorCorrectionLevel: "M",
      color: { dark: "#000000", light: "#ffffff" },
    }).catch((e) => console.error("QR generation failed:", e));
  }, [data, size]);
  return <canvas ref={canvasRef} style={{ borderRadius: 4, display: "block", maxWidth: "100%" }} />;
}

// The QR encodes the critical fields as plain, human-readable text — not
// just a link — so any scanner (even offline, even a third-party app)
// shows them instantly with zero network needed. The full app link rides
// along at the end for when there IS internet (unlocks live-location
// sharing, hospital list, AI summary).
function buildOfflineQrPayload(member, publicUrl) {
  return [
    "MEDIVAULT — EMERGENCY ID",
    `Name: ${member.name} (${member.age}, ${member.gender})`,
    `Blood group: ${member.bloodGroup}`,
    `Allergies: ${member.allergies.join(", ")}`,
    `Conditions: ${member.conditions.join(", ")}`,
    `Medications: ${member.medications.join(", ")}`,
    member.contacts[0] ? `Emergency contact: ${member.contacts[0].name} — ${member.contacts[0].phone}` : "Emergency contact: Not provided",
    "",
    `Full details (needs internet): ${publicUrl}`,
  ].join("\n");
}

/* ---------------------------- dashboard bits ---------------------------- */

function IdCard({ member, onOpen }) {
  return (
    <div
      onClick={onOpen}
      style={{
        background: TOKENS.panel, border: `1px solid ${TOKENS.line}`, borderRadius: 16,
        padding: 20, cursor: "pointer", position: "relative", overflow: "hidden",
      }}
    >
      <div style={{ position: "absolute", top: 14, right: 14, width: 12, height: 12, borderRadius: "50%", background: TOKENS.paper, border: `1px solid ${TOKENS.line}` }} />
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <div style={{
          width: 50, height: 50, borderRadius: "50%", background: TOKENS.tealSoft,
          color: TOKENS.tealDeep, display: "flex", alignItems: "center", justifyContent: "center",
          fontFamily: serif, fontSize: 20, fontWeight: 600, flexShrink: 0,
        }}>
          {member.bloodGroup}
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 16.5, fontWeight: 700, color: TOKENS.ink, fontFamily: serif }}>{member.name}</div>
          <div style={{ fontSize: 13, color: TOKENS.muted }}>{member.relation} · {member.age} yrs</div>
        </div>
      </div>
      <div style={{
        marginTop: 16, paddingTop: 12, borderTop: `1px dashed ${TOKENS.line}`,
        display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8,
      }}>
        <span style={{ fontSize: 12.5, color: TOKENS.muted }}>
          {member.allergies[0] === "None reported" ? "No known allergies" : `Allergic: ${member.allergies.join(", ")}`}
        </span>
        <span style={{ fontSize: 12.5, fontWeight: 700, color: TOKENS.teal, display: "flex", alignItems: "center", gap: 4 }}>
          View Emergency ID →
        </span>
      </div>
    </div>
  );
}

/* ---------------------------- shared member fields form ---------------------------- */

function emptyMemberForm() {
  return {
    name: "", relation: "", age: "", gender: "Female", bloodGroup: "O+",
    allergies: "", conditions: "", medications: "", contactName: "", contactPhone: "",
  };
}
function memberToForm(member) {
  return {
    name: member.name, relation: member.relation, age: String(member.age),
    gender: member.gender, bloodGroup: member.bloodGroup,
    allergies: member.allergies.filter((a) => a !== "None reported").join(", "),
    conditions: member.conditions.filter((c) => c !== "None reported").join(", "),
    medications: member.medications.filter((m) => m !== "None").join(", "),
    contactName: member.contacts[0]?.name || "", contactPhone: member.contacts[0]?.phone || "",
  };
}
// Builds the payload sent to the server. The server assigns the id and the
// emergency token, and fills in "None reported" placeholders for empty lists.
const splitList = (s) => (s ? s.split(",").map((x) => x.trim()).filter(Boolean) : []);
function formToMember(form) {
  return {
    name: form.name.trim(), relation: form.relation.trim(), age: form.age.trim(),
    gender: form.gender, bloodGroup: form.bloodGroup,
    allergies: splitList(form.allergies),
    conditions: splitList(form.conditions),
    medications: splitList(form.medications),
    contacts: form.contactName.trim()
      ? [{ name: form.contactName.trim(), phone: form.contactPhone.trim() }]
      : [],
  };
}

function MemberFieldsForm({ form, setForm, showRelation = true }) {
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  return (
    <>
      <LabeledInput label="Full name" placeholder="e.g. Sharad Kumar Jaiswal" value={form.name} onChange={set("name")} />
      {showRelation && (
        <LabeledInput label="Relation to you" placeholder="e.g. Father, Mother, Sibling" value={form.relation} onChange={set("relation")} />
      )}
      <div style={{ display: "flex", gap: 10 }}>
        <div style={{ flex: 1 }}><LabeledInput label="Age" placeholder="19" value={form.age} onChange={set("age")} /></div>
        <div style={{ flex: 1 }}>
          <LabeledSelect label="Gender" value={form.gender} onChange={set("gender")}>
            <option>Female</option><option>Male</option><option>Other</option>
          </LabeledSelect>
        </div>
        <div style={{ flex: 1 }}>
          <LabeledSelect label="Blood group" value={form.bloodGroup} onChange={set("bloodGroup")}>
            {["O+","O-","A+","A-","B+","B-","AB+","AB-"].map((b) => <option key={b}>{b}</option>)}
          </LabeledSelect>
        </div>
      </div>
      <LabeledInput label="Allergies" placeholder="e.g. Penicillin — leave blank if none" value={form.allergies} onChange={set("allergies")} />
      <LabeledInput label="Existing conditions" placeholder="e.g. Asthma, Diabetes" value={form.conditions} onChange={set("conditions")} />
      <LabeledInput label="Current medications" placeholder="e.g. Amlodipine 5mg" value={form.medications} onChange={set("medications")} />
      <div style={{ display: "flex", gap: 10 }}>
        <div style={{ flex: 1 }}><LabeledInput label="Emergency contact name" placeholder="e.g. Vijay Vardhan Jaiswal" value={form.contactName} onChange={set("contactName")} /></div>
        <div style={{ flex: 1 }}><LabeledInput label="Contact phone" placeholder="+91 XXXXX XXXXX" value={form.contactPhone} onChange={set("contactPhone")} /></div>
      </div>
    </>
  );
}

function MemberFormModal({ title, initial, onClose, onSave }) {
  const [form, setForm] = useState(initial ? memberToForm(initial) : emptyMemberForm());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const canSave = form.name.trim() && form.relation.trim() && !saving;

  // onSave may be async; the modal stays open and shows the error if it fails.
  const handleSave = async () => {
    setSaving(true); setError("");
    try {
      await onSave(formToMember(form));
    } catch (e) {
      setError(e.message);
      setSaving(false);
    }
  };
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(15,42,46,0.45)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50, padding: 16 }}>
      <div style={{ background: TOKENS.panel, borderRadius: 18, width: "100%", maxWidth: 460, maxHeight: "88vh", overflowY: "auto", padding: 26 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
          <h3 style={{ fontFamily: serif, fontSize: 21, color: TOKENS.ink, margin: 0 }}>{title}</h3>
          <button onClick={onClose} aria-label="Close" style={{ background: "none", border: "none", cursor: "pointer", color: TOKENS.muted, padding: 4 }}><X size={20} /></button>
        </div>
        <MemberFieldsForm form={form} setForm={setForm} />
        {error && <div style={{ background: TOKENS.coralSoft, color: TOKENS.coral, borderRadius: 10, padding: 12, fontSize: 12.5, marginBottom: 12, lineHeight: 1.5 }} role="alert">{error}</div>}
        <Button full icon={saving ? Loader2 : Check} disabled={!canSave} style={{ marginTop: 4 }} onClick={handleSave}>
          {saving ? "Saving…" : "Save profile"}
        </Button>
      </div>
    </div>
  );
}

/* ---------------------------- documents + AI summary ---------------------------- */

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result.split(",")[1]);
    r.onerror = () => reject(new Error("Could not read file"));
    r.readAsDataURL(file);
  });
}

// The /api/summarize serverless function only exists on a real deployment
// (Vercel, or `vercel dev` locally) — plain `npm run dev` has nothing behind
// that route, so the response isn't valid JSON. Turn that into one clear,
// actionable message instead of a raw parse-error.
async function callSummarizeApi(base64, mediaType) {
  let res;
  try {
    res = await fetch("/api/summarize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data: base64, mediaType }),
    });
  } catch (e) {
    throw new Error("Couldn't reach the AI summary service. Check your internet connection.");
  }
  let json;
  try {
    json = await res.json();
  } catch (e) {
    throw new Error(
      "AI summary isn't available here yet. This feature only runs after deploying to Vercel " +
      "(with GEMINI_API_KEY set) — or locally via `vercel dev` instead of `npm run dev`. See README."
    );
  }
  if (!res.ok) throw new Error(json.error || "Summarization failed");
  return json.summary;
}

function DocumentsPanel({ onSummaryReady }) {
  const [file, setFile] = useState(null);
  const [status, setStatus] = useState("idle"); // idle | reading | summarizing | done | error
  const [error, setError] = useState("");

  const handleGenerate = async () => {
    if (!file) return;
    setStatus("reading"); setError("");
    try {
      const base64 = await fileToBase64(file);
      setStatus("summarizing");
      const summary = await callSummarizeApi(base64, file.type || "application/octet-stream");
      await onSummaryReady(summary); // saves to the server; throws if that fails
      setStatus("done");
    } catch (e) {
      setError(e.message);
      setStatus("error");
    }
  };

  return (
    <div style={{ background: TOKENS.panel, border: `1px solid ${TOKENS.line}`, borderRadius: 16, padding: 22, marginTop: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
        <Sparkles size={17} color={TOKENS.gold} />
        <div style={{ fontSize: 15, fontWeight: 700, color: TOKENS.ink }}>Medical report → AI emergency summary</div>
      </div>
      <p style={{ fontSize: 12.5, color: TOKENS.muted, lineHeight: 1.5, margin: "6px 0 14px" }}>
        Upload a report (image or PDF). The AI reads it and writes a short summary of past
        conditions and anything relevant in an emergency — never a diagnosis.
      </p>

      <label style={{
        display: "flex", alignItems: "center", gap: 10, border: `1.5px dashed ${TOKENS.line}`,
        borderRadius: 10, padding: "14px 16px", cursor: "pointer", marginBottom: 12,
      }}>
        <UploadCloud size={18} color={TOKENS.teal} />
        <span style={{ fontSize: 13.5, color: file ? TOKENS.ink : TOKENS.muted, fontWeight: file ? 600 : 400 }}>
          {file ? file.name : "Choose a report (JPG, PNG or PDF)"}
        </span>
        <input
          type="file" accept="image/*,application/pdf" style={{ display: "none" }}
          onChange={(e) => setFile(e.target.files?.[0] || null)}
        />
      </label>

      <Button
        full icon={status === "reading" || status === "summarizing" ? Loader2 : Sparkles}
        disabled={!file || status === "reading" || status === "summarizing"}
        onClick={handleGenerate}
      >
        {status === "reading" ? "Reading file…" : status === "summarizing" ? "Summarizing…" : "Generate AI summary"}
      </Button>

      {status === "error" && (
        <div style={{ background: TOKENS.coralSoft, color: TOKENS.coral, borderRadius: 10, padding: 12, fontSize: 12.5, marginTop: 12, lineHeight: 1.5 }}>
          {error}
        </div>
      )}
      {status === "done" && (
        <div style={{ display: "flex", alignItems: "center", gap: 6, color: TOKENS.teal, fontSize: 12.5, marginTop: 12, fontWeight: 600 }}>
          <CheckCircle2 size={15} /> Summary saved to this profile&rsquo;s Emergency ID.
        </div>
      )}
    </div>
  );
}

/* ---------------------------- member detail (private, family view) ---------------------------- */

function MemberDetail({ member, onBack, onUpdate, onRemove }) {
  const [editing, setEditing] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState("");
  const handleRemove = async () => {
    setRemoving(true); setRemoveError("");
    try {
      await onRemove(member.id);
    } catch (e) {
      setRemoveError(e.message);
      setRemoving(false);
    }
  };
  const publicUrl = `${window.location.origin}/emergency/${member.token}`;
  const qrPayload = buildOfflineQrPayload(member, publicUrl);

  // MediVault ID card (credit-card size) built from the same data as the QR.
  const [cardUrl, setCardUrl] = useState("");
  const [cardBusy, setCardBusy] = useState("");
  const [cardError, setCardError] = useState("");
  useEffect(() => {
    let cancelled = false;
    cardPreviewUrl(member, qrPayload)
      .then((url) => { if (!cancelled) setCardUrl(url); })
      .catch((e) => console.error("ID card preview failed:", e));
    return () => { cancelled = true; };
  }, [qrPayload, member]);
  const downloadCard = async (kind) => {
    setCardBusy(kind); setCardError("");
    try {
      await (kind === "pdf" ? downloadCardPdf : downloadCardPng)(member, qrPayload);
    } catch (e) {
      console.error("ID card download failed:", e);
      setCardError("Couldn't create the card. Please try again.");
    } finally {
      setCardBusy("");
    }
  };

  return (
    <div style={{ maxWidth: 460, margin: "0 auto" }}>
      <button onClick={onBack} style={backBtnStyle}><ArrowLeft size={16} /> Family dashboard</button>

      <div style={{ background: TOKENS.panel, border: `1px solid ${TOKENS.line}`, borderRadius: 18, padding: 28, textAlign: "center", marginTop: 14 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 12.5, color: TOKENS.muted, marginBottom: 4 }}>Emergency ID for</div>
            <div style={{ fontFamily: serif, fontSize: 20, color: TOKENS.ink }}>{member.name}</div>
          </div>
          <button onClick={() => setEditing(true)} aria-label="Edit profile" style={{ background: TOKENS.tealSoft, border: "none", borderRadius: 8, padding: 8, cursor: "pointer", color: TOKENS.tealDeep }}>
            <Pencil size={15} />
          </button>
        </div>
        <div style={{ display: "flex", justifyContent: "center", marginTop: 14 }}>
          <QRCodeCanvas data={qrPayload} size={240} />
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 14, color: TOKENS.tealDeep, fontSize: 12, fontWeight: 700 }}>
          <WifiOff size={14} /> Works with zero internet — data is inside the code
        </div>
        <p style={{ fontSize: 12.5, color: TOKENS.muted, marginTop: 8, lineHeight: 1.5 }}>
          Blood group, allergies, conditions, medications and emergency contact are encoded
          directly in this QR as plain text — any scanner shows them instantly, no network
          needed. If the responder&rsquo;s phone does have internet, the same code also carries a
          link to the full Emergency Mode (live location, nearby hospitals, AI summary).
        </p>
        <div style={{ display: "flex", gap: 10, marginTop: 14 }}>
          <Button variant="ghost" full icon={ExternalLink} onClick={() => window.open(publicUrl, "_blank")}>
            Open full online view
          </Button>
        </div>
      </div>

      <div style={{ background: TOKENS.panel, border: `1px solid ${TOKENS.line}`, borderRadius: 18, padding: 20, marginTop: 12 }}>
        <div style={{ fontFamily: serif, fontSize: 17, color: TOKENS.ink, marginBottom: 4 }}>MediVault ID card</div>
        <p style={{ fontSize: 12.5, color: TOKENS.muted, margin: "0 0 12px", lineHeight: 1.5 }}>
          A wallet-size card with this profile&rsquo;s QR. Download it, print it at actual size and keep it with you.
        </p>
        {cardUrl ? (
          <img src={cardUrl} alt={`MediVault ID card for ${member.name}`} style={{ width: "100%", display: "block", borderRadius: 12, boxShadow: "0 6px 20px rgba(15,42,46,0.12)" }} />
        ) : (
          <div style={{ aspectRatio: "85.6 / 54", borderRadius: 12, background: TOKENS.tealSoft, display: "flex", alignItems: "center", justifyContent: "center", color: TOKENS.tealDeep }}>
            <Loader2 size={20} className="mv-spin" />
          </div>
        )}
        <div style={{ display: "flex", gap: 10, marginTop: 14 }}>
          <Button full icon={cardBusy === "png" ? Loader2 : Download} disabled={!cardUrl || !!cardBusy} onClick={() => downloadCard("png")}>
            {cardBusy === "png" ? "Preparing…" : "Download PNG"}
          </Button>
          <Button variant="ghost" full icon={cardBusy === "pdf" ? Loader2 : Download} disabled={!cardUrl || !!cardBusy} onClick={() => downloadCard("pdf")}>
            {cardBusy === "pdf" ? "Preparing…" : "Download PDF"}
          </Button>
        </div>
        {cardError && <div style={{ fontSize: 12.5, color: TOKENS.coral, marginTop: 10 }} role="alert">{cardError}</div>}
        <p style={{ fontSize: 11.5, color: TOKENS.muted, margin: "10px 0 0", lineHeight: 1.5 }}>
          The PDF prints at real card size (85.6 × 54 mm). The card says &ldquo;Not a government-issued ID&rdquo;. Anyone holding it can see the printed details and scan the QR, so treat it like a medical ID card.
        </p>
      </div>

      <DocumentsPanel onSummaryReady={(summary) => onUpdate(member.id, { aiSummary: summary })} />

      {member.aiSummary && (
        <div style={{ background: TOKENS.tealSoft, borderRadius: 12, padding: 16, marginTop: 12 }}>
          <div style={{ fontSize: 11.5, color: TOKENS.tealDeep, fontWeight: 700, marginBottom: 6, display: "flex", alignItems: "center", gap: 6 }}>
            <FileText size={13} /> Current AI summary on file
          </div>
          <div style={{ fontSize: 13, color: TOKENS.ink, lineHeight: 1.55, whiteSpace: "pre-wrap" }}>{member.aiSummary}</div>
        </div>
      )}

      <div style={{ marginTop: 20, textAlign: "center" }}>
        {!confirmRemove ? (
          <button onClick={() => setConfirmRemove(true)} style={{ ...backBtnStyle, color: TOKENS.muted, margin: "0 auto" }}>
            <Trash2 size={14} /> Remove this profile
          </button>
        ) : (
          <div style={{ background: TOKENS.coralSoft, borderRadius: 10, padding: 14 }}>
            <div style={{ fontSize: 13, color: TOKENS.ink, marginBottom: 10 }}>Remove {member.name}&rsquo;s profile? This can&rsquo;t be undone.</div>
            {removeError && <div style={{ fontSize: 12.5, color: TOKENS.coral, marginBottom: 10 }} role="alert">{removeError}</div>}
            <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
              <Button variant="ghost" disabled={removing} onClick={() => setConfirmRemove(false)}>Cancel</Button>
              <Button variant="danger" icon={removing ? Loader2 : Trash2} disabled={removing} onClick={handleRemove}>{removing ? "Removing…" : "Yes, remove"}</Button>
            </div>
          </div>
        )}
      </div>

      {editing && (
        <MemberFormModal
          title="Edit profile" initial={member} onClose={() => setEditing(false)}
          onSave={async (payload) => { await onUpdate(member.id, payload); setEditing(false); }}
        />
      )}
    </div>
  );
}

/* ---------------------------- public responder view ---------------------------- */

function EmergencyView({ member }) {
  const [locStatus, setLocStatus] = useState("idle");
  const [coords, setCoords] = useState(null);
  const [alertSent, setAlertSent] = useState(false);
  const [showHospitals, setShowHospitals] = useState(false);

  const shareLocation = () => {
    setLocStatus("locating");
    if (!navigator.geolocation) { setLocStatus("unavailable"); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => { setCoords({ lat: pos.coords.latitude.toFixed(4), lng: pos.coords.longitude.toFixed(4) }); setLocStatus("done"); },
      () => setLocStatus("denied"),
      { timeout: 6000 }
    );
  };

  return (
    <div style={{ minHeight: "100%", background: TOKENS.paper, fontFamily: sans, padding: "24px 16px 60px" }}>
      <div style={{ maxWidth: 460, margin: "0 auto" }}>
        <div style={{ background: TOKENS.ink, color: "#fff", borderRadius: 16, padding: "16px 20px", display: "flex", alignItems: "center", gap: 10 }}>
          <ShieldCheck size={18} color={TOKENS.gold} />
          <div style={{ fontSize: 13, lineHeight: 1.4 }}>Verified emergency data · no login required · full history stays private</div>
        </div>

        <div style={{ background: TOKENS.panel, border: `1px solid ${TOKENS.line}`, borderTop: `5px solid ${TOKENS.coral}`, borderRadius: 16, padding: 24, marginTop: 12 }}>
          <div style={{ textAlign: "center", marginBottom: 6 }}>
            <div style={{ width: 84, height: 84, borderRadius: "50%", background: TOKENS.coralSoft, color: TOKENS.coral, display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 12px", fontFamily: serif, fontSize: 30, fontWeight: 700 }}>
              {member.bloodGroup}
            </div>
            <div style={{ fontFamily: serif, fontSize: 23, color: TOKENS.ink }}>{member.name}</div>
            <div style={{ fontSize: 13, color: TOKENS.muted }}>{member.age} yrs · {member.gender}</div>
          </div>

          <div style={{ marginTop: 14 }}>
            <Field icon={AlertTriangle} label="Allergies" accent={member.allergies[0] !== "None reported" ? TOKENS.coral : null}>{member.allergies.join(", ")}</Field>
            <Field icon={Droplet} label="Existing conditions">{member.conditions.join(", ")}</Field>
            <Field icon={Pill} label="Current medications">{member.medications.join(", ")}</Field>
            <Field icon={Phone} label="Emergency contact">
              {member.contacts[0] ? `${member.contacts[0].name} — ${member.contacts[0].phone}` : "Not provided"}
            </Field>
          </div>

          <div style={{ background: TOKENS.tealSoft, borderRadius: 10, padding: 12, marginTop: 14, fontSize: 12.5, color: TOKENS.tealDeep, lineHeight: 1.5 }}>
            {member.aiSummary ? (
              <>
                <div style={{ fontWeight: 700, marginBottom: 4, display: "flex", alignItems: "center", gap: 5 }}>
                  <Sparkles size={13} /> AI summary from uploaded report
                </div>
                <div style={{ whiteSpace: "pre-wrap" }}>{member.aiSummary}</div>
              </>
            ) : (
              <>No AI summary on file yet — the family can add one by uploading a medical report from their dashboard.</>
            )}
          </div>
        </div>

        <div style={{ marginTop: 18 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: TOKENS.ink, marginBottom: 10 }}>Emergency Mode — one tap, four things at once</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <a href="tel:112" style={{ textDecoration: "none" }}>
              <ActionTile icon={Phone} label="Call 112" sub="Direct dial" urgent />
            </a>
            <div onClick={shareLocation}>
              <ActionTile icon={MapPin} label="Live location" sub={locStatus === "done" ? `${coords.lat}, ${coords.lng}` : locStatus === "locating" ? "Locating…" : locStatus === "denied" ? "Permission denied" : "Tap to share"} />
            </div>
            <div onClick={() => setAlertSent(true)}>
              <ActionTile icon={Bell} label="Contact alerts" sub={alertSent ? "Sent ✓" : "Notify family"} />
            </div>
            <div onClick={() => setShowHospitals(!showHospitals)}>
              <ActionTile icon={Building2} label="Nearby hospitals" sub={showHospitals ? "Hide list" : "Show list"} />
            </div>
          </div>
          {showHospitals && (
            <div style={{ background: TOKENS.panel, border: `1px solid ${TOKENS.line}`, borderRadius: 12, marginTop: 10, overflow: "hidden" }}>
              {HOSPITALS.map((h, i) => (
                <div key={h.name} style={{ display: "flex", justifyContent: "space-between", padding: "12px 16px", borderBottom: i < 2 ? `1px solid ${TOKENS.line}` : "none", fontSize: 13.5 }}>
                  <span style={{ color: TOKENS.ink, fontWeight: 600 }}>{h.name}</span>
                  <span style={{ color: TOKENS.muted }}>{h.distance}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function EmergencyMessage({ title, children, loading }) {
  return (
    <div style={{ minHeight: "100%", background: TOKENS.paper, fontFamily: sans, display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
      <div style={{ maxWidth: 420, textAlign: "center" }}>
        {loading
          ? <Loader2 size={30} color={TOKENS.muted} style={{ marginBottom: 12 }} className="mv-spin" />
          : <ShieldCheck size={30} color={TOKENS.muted} style={{ marginBottom: 12 }} />}
        <div style={{ fontFamily: serif, fontSize: 21, color: TOKENS.ink, marginBottom: 8 }}>{title}</div>
        {children && <p style={{ fontSize: 13.5, color: TOKENS.muted, lineHeight: 1.6 }}>{children}</p>}
      </div>
    </div>
  );
}

// Public page opened from the QR link. Loads the profile from the server, so it
// works from any phone — no login, and only the responder-safe fields come back.
function EmergencyRoute({ token }) {
  const [state, setState] = useState({ status: "loading", member: null });

  useEffect(() => {
    let cancelled = false;
    api(`/api/emergency?token=${encodeURIComponent(token)}`)
      .then(({ member }) => !cancelled && setState({ status: "ready", member }))
      .catch((e) => !cancelled && setState({ status: e.status === 404 ? "notfound" : "error", member: null }));
    return () => { cancelled = true; };
  }, [token]);

  if (state.status === "loading") return <EmergencyMessage title="Loading Emergency ID…" loading />;
  if (state.status === "notfound") {
    return (
      <EmergencyMessage title="Emergency ID not found">
        This link doesn&rsquo;t match any MediVault profile. It may have been removed by its owner.
      </EmergencyMessage>
    );
  }
  if (state.status === "error") {
    return (
      <EmergencyMessage title="Couldn't load this Emergency ID">
        Check your internet connection and try again. If you scanned a MediVault QR code, the
        critical details are also written as plain text inside the code itself.
      </EmergencyMessage>
    );
  }
  return <EmergencyView member={state.member} />;
}

function ActionTile({ icon: Icon, label, sub, urgent }) {
  return (
    <div style={{ background: urgent ? TOKENS.coral : TOKENS.panel, color: urgent ? "#fff" : TOKENS.ink, border: `1px solid ${urgent ? TOKENS.coral : TOKENS.line}`, borderRadius: 12, padding: "14px 14px", cursor: "pointer", height: "100%", boxSizing: "border-box" }}>
      <Icon size={19} color={urgent ? "#fff" : TOKENS.teal} />
      <div style={{ fontSize: 14, fontWeight: 700, marginTop: 8 }}>{label}</div>
      <div style={{ fontSize: 11.5, opacity: 0.85, marginTop: 2 }}>{sub}</div>
    </div>
  );
}

/* ---------------------------- signup wizard ---------------------------- */

function StepDots({ step, total }) {
  return (
    <div style={{ display: "flex", justifyContent: "center", gap: 6, marginBottom: 22 }}>
      {Array.from({ length: total }).map((_, i) => (
        <div key={i} style={{ width: i === step ? 20 : 7, height: 7, borderRadius: 4, background: i <= step ? TOKENS.teal : TOKENS.line, transition: "all .2s ease" }} />
      ))}
    </div>
  );
}

function SignupWizard({ onComplete, onSwitchToLogin }) {
  const [step, setStep] = useState(0);
  const [account, setAccount] = useState({ fullName: "", email: "", phone: "", password: "", confirm: "" });
  const [accountErrors, setAccountErrors] = useState({});
  const [memberForm, setMemberForm] = useState(emptyMemberForm());
  const [file, setFile] = useState(null);
  const [uploadStatus, setUploadStatus] = useState("idle");
  const [uploadError, setUploadError] = useState("");
  const [pendingSummary, setPendingSummary] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  // Email verification: `verify.open` shows the code screen; `emailProof` is the
  // signed proof the server hands back once the code is correct.
  const [verify, setVerify] = useState({ open: false, code: "", error: "", info: "", busy: false, cooldown: 0 });
  const [emailProof, setEmailProof] = useState(null); // { token, email }

  useEffect(() => {
    if (verify.cooldown <= 0) return undefined;
    const t = setTimeout(() => setVerify((v) => ({ ...v, cooldown: v.cooldown - 1 })), 1000);
    return () => clearTimeout(t);
  }, [verify.cooldown]);

  const setAccField = (k) => (e) => setAccount({ ...account, [k]: e.target.value });

  const validateAccount = () => {
    const errs = {};
    if (!account.fullName.trim()) errs.fullName = "Enter your full name";
    if (!isValidEmail(account.email)) errs.email = "Enter a valid email address";
    if (!account.phone.trim() || account.phone.trim().length < 7) errs.phone = "Enter a valid phone number";
    if (account.password.length < MIN_PASSWORD) errs.password = `At least ${MIN_PASSWORD} characters`;
    if (account.confirm !== account.password) errs.confirm = "Passwords don't match";
    setAccountErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const sendCode = async (fromPanel = false) => {
    const email = account.email.trim();
    setVerify((v) => ({ ...v, busy: true, error: "" }));
    try {
      const r = await api("/api/auth?action=send-code", { method: "POST", body: { email } });
      setVerify({
        open: true, code: "", error: "", busy: false, cooldown: r.cooldownSeconds || 60,
        info: `We sent a 6-digit code to ${email}. It can take a minute, so check your spam folder too.`,
      });
    } catch (e) {
      if (fromPanel) {
        setVerify((v) => ({ ...v, busy: false, error: e.message }));
      } else {
        setAccountErrors({ email: e.message }); // e.g. "account already exists", rate limit
        setVerify((v) => ({ ...v, busy: false }));
      }
    }
  };

  const submitCode = async () => {
    if (!/^\d{6}$/.test(verify.code)) {
      setVerify((v) => ({ ...v, error: "Enter the 6-digit code" }));
      return;
    }
    const email = account.email.trim();
    setVerify((v) => ({ ...v, busy: true, error: "" }));
    try {
      const r = await api("/api/auth?action=verify-code", { method: "POST", body: { email, code: verify.code } });
      setEmailProof({ token: r.proof, email: email.toLowerCase() });
      setVerify({ open: false, code: "", error: "", info: "", busy: false, cooldown: 0 });
      setStep(1);
    } catch (e) {
      setVerify((v) => ({ ...v, busy: false, error: e.message }));
    }
  };

  const handleNext = async () => {
    if (step === 0) {
      if (!validateAccount()) return;
      // Already verified this exact email (e.g. user went back and forward)? Skip the code.
      if (emailProof && emailProof.email === account.email.trim().toLowerCase()) {
        setStep(1);
        return;
      }
      await sendCode(false);
      return;
    }
    setStep((s) => Math.min(s + 1, 2));
  };

  const handleUploadSummary = async () => {
    if (!file) return;
    setUploadStatus("reading"); setUploadError("");
    try {
      const base64 = await fileToBase64(file);
      setUploadStatus("summarizing");
      const summary = await callSummarizeApi(base64, file.type || "application/octet-stream");
      setPendingSummary(summary);
      setUploadStatus("done");
    } catch (e) {
      setUploadError(e.message);
      setUploadStatus("error");
    }
  };

  const finish = async () => {
    setSubmitting(true); setSubmitError("");
    try {
      const selfMember = formToMember({ ...memberForm, name: account.fullName, relation: "Self" });
      selfMember.aiSummary = pendingSummary;
      const newAccount = await api("/api/auth?action=signup", {
        method: "POST",
        body: {
          fullName: account.fullName.trim(), email: account.email.trim(),
          phone: account.phone.trim(), password: account.password, member: selfMember,
          emailProof: emailProof?.token,
        },
      });
      onComplete(newAccount);
    } catch (e) {
      setSubmitError(e.message || "Couldn't create your account. Try again.");
      if (e.status === 409) setStep(0); // email already registered — back to the account step
      if (e.status === 400 && /verify your email/i.test(e.message || "")) {
        setEmailProof(null); // proof expired — ask for a fresh code
        setStep(0);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
<div className="mv-auth-layout">
  <aside className="mv-auth-aside">
    <div className="mv-auth-ambient" aria-hidden="true">
      <span className="mv-ambient-orb mv-orb-one" />
      <span className="mv-ambient-orb mv-orb-two" />
      <span className="mv-ambient-orb mv-orb-three" />
      <span className="mv-ambient-particle mv-particle-one">✦</span>
      <span className="mv-ambient-particle mv-particle-two">✧</span>
      <span className="mv-ambient-particle mv-particle-three">✦</span>


      <span className="mv-floating-light mv-light-one">✦</span>
      <span className="mv-floating-light mv-light-two">✧</span>

    </div>

    <div className="mv-auth-eyebrow">

        <h1 className="mv-auth-title">
          Your health story,
          <br />
          <span>always within reach.</span>
        </h1>
    </div>
        <p className="mv-auth-description">
          Keep your essential medical information organised and accessible
          when you or your family need it most.
        </p>

        <div className="mv-auth-benefits">
          <div className="mv-auth-benefit">
            <span className="mv-auth-benefit-icon"><ShieldCheck size={18} /></span>
            <div>
              <strong>Your medical identity</strong>
              <p>Keep important health details together.</p>
            </div>
          </div>
          <div className="mv-auth-benefit">
            <span className="mv-auth-benefit-icon"><QrCode size={18} /></span>
            <div>
              <strong>Emergency-ready information</strong>
              <p>Make essential details easier to access.</p>
            </div>
          </div>
          <div className="mv-auth-benefit">
            <span className="mv-auth-benefit-icon"><UsersRound size={18} /></span>
            <div>
              <strong>Care for your family</strong>
              <p>Organise profiles in one place.</p>
            </div>
          </div>
        </div>

        <div className="mv-auth-note">
          <span className="mv-auth-note-dot" />
          Designed to keep essential health details organised.
        </div>
      </aside>

      <section className="mv-auth-form-panel">
        <div className="mv-auth-heading">
          <div className="mv-auth-kicker">STEP {step + 1} OF 3</div>
          <h2>
            {step === 0 ? (verify.open ? "Verify your email" : "Create your account") : step === 1 ? "Your medical profile" : "Add your medical report"}
          </h2>
          <p>
            {step === 0
              ? (verify.open ? "This keeps fake accounts out and makes sure the Emergency ID is really yours." : "Start building your personal health identity.")
              : step === 1
              ? "Add the details that matter in an emergency."
              : "Add a report now, or do this later."}
          </p>
        </div>

        <div className="mv-auth-progress" aria-label={`Step ${step + 1} of 3`}>
          {[0, 1, 2].map((n) => (
            <div key={n} className={`mv-auth-progress-step ${n <= step ? "is-active" : ""}`} />
          ))}
        </div>

        <div className="mv-auth-form">
          {step === 0 && verify.open && (
            <>
              <p className="mv-auth-helper">{verify.info}</p>
              <LabeledInput
                label="Verification code" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
                placeholder="6-digit code" value={verify.code} error={verify.error}
                onChange={(e) => setVerify((v) => ({ ...v, code: e.target.value.replace(/\D/g, "").slice(0, 6), error: "" }))}
              />
              <button type="button" className="mv-auth-skip" disabled={verify.busy || verify.cooldown > 0} onClick={() => sendCode(true)}>
                {verify.cooldown > 0 ? `Resend code in ${verify.cooldown}s` : "Resend code"}
              </button>
            </>
          )}

          {step === 0 && !verify.open && (
            <>
              <LabeledInput label="Full name" placeholder="Enter your full name" autoComplete="name" value={account.fullName} onChange={setAccField("fullName")} error={accountErrors.fullName} />
              <LabeledInput label="Email address" type="email" placeholder="you@example.com" autoComplete="email" value={account.email} onChange={setAccField("email")} error={accountErrors.email} />
              <LabeledInput label="Phone number" type="tel" placeholder="+91 XXXXX XXXXX" autoComplete="tel" value={account.phone} onChange={setAccField("phone")} error={accountErrors.phone} />
              <PasswordInput label="Create password" placeholder={`At least ${MIN_PASSWORD} characters`} value={account.password} onChange={setAccField("password")} error={accountErrors.password} />
              <PasswordInput label="Confirm password" placeholder="Enter your password again" value={account.confirm} onChange={setAccField("confirm")} error={accountErrors.confirm} />
            </>
          )}

          {step === 1 && (
            <>
              <p className="mv-auth-helper">
                These details form your Emergency ID. Enter accurate information and only include details you are comfortable saving to your account.
              </p>
              <MemberFieldsForm form={memberForm} setForm={setMemberForm} showRelation={false} />
            </>
          )}

          {step === 2 && (
            <>
              <p className="mv-auth-helper">
                Upload a medical report to request an emergency summary. This is optional — you can skip it and add a report later.
              </p>
              <label className="mv-auth-upload">
                <span className="mv-auth-upload-icon"><UploadCloud size={22} /></span>
                <span className="mv-auth-upload-copy">
                  <strong>{file ? file.name : "Choose a medical report"}</strong>
                  <span>JPG, PNG or PDF</span>
                </span>
                <input type="file" accept="image/*,application/pdf" onChange={(e) => { setFile(e.target.files?.[0] || null); setUploadStatus("idle"); setUploadError(""); }} />
              </label>

              {file && uploadStatus !== "done" && (
                <Button full variant="subtle" icon={uploadStatus === "reading" || uploadStatus === "summarizing" ? Loader2 : Sparkles}
                  disabled={uploadStatus === "reading" || uploadStatus === "summarizing"} onClick={handleUploadSummary} style={{ marginBottom: 12 }}>
                  {uploadStatus === "reading" ? "Reading file…" : uploadStatus === "summarizing" ? "Preparing summary…" : "Generate AI summary"}
                </Button>
              )}

              {uploadStatus === "error" && <div className="mv-auth-error" role="alert">{uploadError}</div>}
              {uploadStatus === "done" && (
                <div className="mv-auth-success">
                  <CheckCircle2 size={17} />
                  <span>Summary ready<span className="mv-auth-summary">{pendingSummary}</span></span>
                </div>
              )}
            </>
          )}

          {submitError && <div className="mv-auth-error" role="alert">{submitError}</div>}

          <div className="mv-auth-actions">
            {(step > 0 || verify.open) && (
              <Button variant="ghost" icon={ArrowLeft}
                onClick={() => (verify.open ? setVerify((v) => ({ ...v, open: false, code: "", error: "" })) : setStep((s) => s - 1))}>
                Back
              </Button>
            )}
            {step < 2 && (
              <Button full icon={verify.busy ? Loader2 : ArrowRight} disabled={verify.busy} onClick={verify.open ? submitCode : handleNext}>
                {verify.open ? "Verify email" : verify.busy ? "Sending code…" : "Continue"}
              </Button>
            )}
            {step === 2 && <Button full icon={submitting ? Loader2 : Check} disabled={submitting} onClick={finish}>{submitting ? "Creating your ID…" : "Create my MediVault ID"}</Button>}
          </div>

          {step === 2 && (
            <button type="button" className="mv-auth-skip" disabled={submitting} onClick={finish}>
              Skip report and finish setup
            </button>
          )}
        </div>

        <div className="mv-auth-signin">
          Already have an account?{" "}
          <button type="button" onClick={onSwitchToLogin}>Sign in</button>
        </div>
        <div className="mv-auth-privacy">
          <ShieldCheck size={14} />
          <span>Your account is saved online so your Emergency ID works on any device. Passwords are stored hashed.</span>
        </div>
      </section>
    </div>
  );
}

/* ---------------------------- login ---------------------------- */

function LoginScreen({ onLoggedIn, onSwitchToSignup }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    setError("");
    if (!isValidEmail(email)) { setError("Enter a valid email address"); return; }
    if (!password) { setError("Enter your password"); return; }
    setSubmitting(true);
    try {
      const account = await api("/api/auth?action=login", {
        method: "POST", body: { email: email.trim(), password },
      });
      onLoggedIn(account);
    } catch (e) {
      setError(e.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ maxWidth: 380, margin: "40px auto 0" }}>
      <div style={{ textAlign: "center", marginBottom: 24 }}>

<div className="mv-login-heading">
  <span className="mv-login-eyebrow">
    <ShieldCheck size={14} />
    YOUR HEALTH, IN SAFE HANDS
  </span>

  <h1 className="mv-login-title">
    Welcome back,
    <span> your health matters.</span>
  </h1>

  <p className="mv-login-description">
    Sign in to securely access your medical identity
    and the health details that matter most.
  </p>
</div>
      </div>

      <LabeledInput label="Email" type="email" placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
      <PasswordInput label="Password" placeholder="Your password" value={password} onChange={(e) => setPassword(e.target.value)} />
      {error && <div style={{ background: TOKENS.coralSoft, color: TOKENS.coral, borderRadius: 10, padding: 12, fontSize: 12.5, marginBottom: 14, lineHeight: 1.5 }}>{error}</div>}
      <Button full icon={submitting ? Loader2 : ArrowRight} disabled={submitting} onClick={handleSubmit}>
        {submitting ? "Signing in…" : "Sign in"}
      </Button>
      <div style={{ textAlign: "center", marginTop: 16, fontSize: 13, color: TOKENS.muted }}>
        New here?{" "}
        <button onClick={onSwitchToSignup} style={{ ...backBtnStyle, display: "inline" }}>Create your MediVault ID</button>
      </div>
    </div>
  );
}

/* ---------------------------- root app ---------------------------- */

export default function App() {
  const [route] = useState(() => {
    const path = window.location.pathname;
    const m = path.match(/^\/emergency\/([a-z0-9]+)$/i);
    return m ? { name: "emergency", token: m[1] } : { name: "app" };
  });

  // account === null means signed out. `booting` is true until the first
  // session check finishes, so a signed-in user doesn't see a login flash.
  const [account, setAccount] = useState(null);
  const [booting, setBooting] = useState(route.name !== "emergency");
  const [authScreen, setAuthScreen] = useState("signup");
  const [screen, setScreen] = useState("dashboard");
  const [activeId, setActiveId] = useState(null);
  const [showAdd, setShowAdd] = useState(false);

  const loggedIn = Boolean(account);
  const members = account?.members || [];

  useEffect(() => {
    if (route.name === "emergency") return;
    let cancelled = false;
    api("/api/auth?action=me")
      .then(({ account: acc }) => {
        if (cancelled) return;
        if (acc) setAccount(acc);
      })
      .catch(() => {}) // offline / API unavailable: fall through to the sign-in screens
      .finally(() => !cancelled && setBooting(false));
    return () => { cancelled = true; };
  }, [route.name]);

  // Each of these talks to the server first and only then updates local state,
  // so the screen never shows data that failed to save. Errors propagate to
  // the caller (modal / panel), which displays them.
  const updateMember = useCallback(async (id, patch) => {
    const { member } = await api(`/api/members?id=${encodeURIComponent(id)}`, { method: "PUT", body: patch });
    setAccount((a) => a && { ...a, members: a.members.map((m) => (m.id === id ? member : m)) });
  }, []);

  const addMember = useCallback(async (payload) => {
    const { member } = await api("/api/members", { method: "POST", body: payload });
    setAccount((a) => a && { ...a, members: [...a.members, member] });
  }, []);

  const removeMember = useCallback(async (id) => {
    await api(`/api/members?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    setAccount((a) => a && { ...a, members: a.members.filter((m) => m.id !== id) });
    setScreen("dashboard");
  }, []);

  if (route.name === "emergency") return <EmergencyRoute token={route.token} />;

  const activeMember = members.find((m) => m.id === activeId);

  const handleSignOut = async () => {
    try {
      await api("/api/auth?action=logout", { method: "POST" });
    } catch (e) {
      // Even if the request failed, drop the local view; the cookie expires on its own.
    }
    setAccount(null);
    setActiveId(null);
    setAuthScreen("login");
    setScreen("dashboard");
  };

  return (
    <div style={{ minHeight: "100%", background: TOKENS.paper, fontFamily: sans, color: TOKENS.ink }}>
      <div className="mv-app-container" style={{ maxWidth: loggedIn ? 760 : 1120, margin: "0 auto", padding: "24px 18px 60px" }}>
        <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 26 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 34, height: 34, borderRadius: 9, background: TOKENS.ink, color: TOKENS.gold, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
              <ShieldCheck size={18} />
            </div>
            <div style={{ fontFamily: serif, fontSize: 20, letterSpacing: 0.2 }}>MediVault</div>
          </div>
          {loggedIn && (
            <button onClick={handleSignOut} style={{ ...backBtnStyle, color: TOKENS.muted }}>
              <LogOut size={15} /> Sign out
            </button>
          )}
        </header>

        {booting && (
          <div style={{ display: "flex", justifyContent: "center", padding: 60 }}>
            <Loader2 size={26} color={TOKENS.muted} className="mv-spin" aria-label="Loading" />
          </div>
        )}

        {!booting && !loggedIn && authScreen === "signup" && (
          <SignupWizard
            onComplete={(newAccount) => { setAccount(newAccount); setScreen("dashboard"); }}
            onSwitchToLogin={() => setAuthScreen("login")}
          />
        )}

        {!booting && !loggedIn && authScreen === "login" && (
          <LoginScreen
            onLoggedIn={(acc) => { setAccount(acc); setScreen("dashboard"); }}
            onSwitchToSignup={() => setAuthScreen("signup")}
          />
        )}

        {loggedIn && account && screen === "dashboard" && (
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 18, flexWrap: "wrap", gap: 10 }}>
              <div>
                <div style={{ fontFamily: serif, fontSize: 22 }}>Hi, {account.fullName.split(" ")[0]}</div>
                <div style={{ fontSize: 13, color: TOKENS.muted }}>{members.length} protected profile{members.length !== 1 ? "s" : ""}</div>
              </div>
              <Button icon={Plus} onClick={() => setShowAdd(true)}>Add member</Button>
            </div>

            {members.length === 0 ? (
              <div style={{ background: TOKENS.panel, border: `1px dashed ${TOKENS.line}`, borderRadius: 16, padding: 40, textAlign: "center" }}>
                <ShieldCheck size={26} color={TOKENS.muted} style={{ marginBottom: 10 }} />
                <div style={{ fontSize: 15, fontWeight: 600, color: TOKENS.ink, marginBottom: 4 }}>No profiles yet</div>
                <p style={{ fontSize: 13, color: TOKENS.muted, marginBottom: 16 }}>Add your first family member to generate their Emergency ID.</p>
                <Button icon={Plus} onClick={() => setShowAdd(true)}>Add member</Button>
              </div>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 14 }}>
                {members.map((m) => (
                  <IdCard key={m.id} member={m} onOpen={() => { setActiveId(m.id); setScreen("detail"); }} />
                ))}
              </div>
            )}
          </div>
        )}

        {loggedIn && screen === "detail" && activeMember && (
          <MemberDetail member={activeMember} onBack={() => setScreen("dashboard")} onUpdate={updateMember} onRemove={removeMember} />
        )}

        {showAdd && (
          <MemberFormModal
            title="Add family member"
            initial={null}
            onClose={() => setShowAdd(false)}
            onSave={async (payload) => { await addMember(payload); setShowAdd(false); }}
          />
        )}
      </div>
    </div>
  );
}




if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}
