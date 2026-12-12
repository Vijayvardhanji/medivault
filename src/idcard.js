// MediVault ID card: drawn on a canvas, so it needs no extra npm packages.
// Credit-card size (85.6 x 54 mm) at 300 dpi = 1012 x 638 px.
//   - renderIdCard()      -> canvas
//   - downloadCardPng()   -> transparent-corner PNG
//   - downloadCardPdf()   -> A4 PDF with the card at its real printed size
import QRCode from "qrcode";

const W = 1012;
const H = 638;

const C = {
  ink: "#0F2A2E",
  paper: "#F6F8F6",
  teal: "#0E7C7B",
  tealDeep: "#0A5F5E",
  tealSoft: "#E1F1EE",
  line: "#DCE6E2",
  muted: "#5B7472",
  coral: "#DD4E2C",
};
const SERIF = 'Georgia, "Times New Roman", serif';
const SANS = '"Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Shrinks the font until the text fits, then falls back to an ellipsis.
function fitText(ctx, text, maxW, size, minSize, weight, family) {
  let s = size;
  const set = () => { ctx.font = `${weight} ${s}px ${family}`; };
  set();
  while (ctx.measureText(text).width > maxW && s > minSize) { s -= 2; set(); }
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxW) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

// Word-wraps into at most `maxLines` lines; the last line gets an ellipsis if cut.
function wrapLines(ctx, text, maxW, maxLines) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width <= maxW) { line = test; continue; }
    if (line) lines.push(line);
    line = words[i];
    if (lines.length === maxLines) break;
  }
  if (lines.length < maxLines && line) lines.push(line);
  const used = lines.join(" ").split(/\s+/).length;
  if (lines.length === maxLines && used < words.length) {
    let last = lines[maxLines - 1];
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxW) last = last.slice(0, -1);
    lines[maxLines - 1] = `${last.trimEnd()}…`;
  }
  return lines;
}

function drawShield(ctx, cx, cy, s) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - s * 0.5);
  ctx.lineTo(cx + s * 0.42, cy - s * 0.32);
  ctx.lineTo(cx + s * 0.42, cy + s * 0.05);
  ctx.quadraticCurveTo(cx + s * 0.42, cy + s * 0.35, cx, cy + s * 0.5);
  ctx.quadraticCurveTo(cx - s * 0.42, cy + s * 0.35, cx - s * 0.42, cy + s * 0.05);
  ctx.lineTo(cx - s * 0.42, cy - s * 0.32);
  ctx.closePath();
  ctx.fillStyle = "#fff";
  ctx.fill();
  // medical cross
  ctx.fillStyle = C.teal;
  const a = s * 0.1;
  const b = s * 0.26;
  ctx.fillRect(cx - a, cy - b, a * 2, b * 2);
  ctx.fillRect(cx - b, cy - a, b * 2, a * 2);
}

function label(ctx, text, x, y) {
  ctx.fillStyle = C.muted;
  ctx.font = `700 16px ${SANS}`;
  if ("letterSpacing" in ctx) ctx.letterSpacing = "2px";
  ctx.textAlign = "left";
  ctx.fillText(text, x, y);
  if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
}

// `opaque` paints white behind the rounded corners (needed for the PDF, where
// JPEG has no transparency). The PNG keeps transparent corners.
export async function renderIdCard(member, qrPayload, { opaque = false } = {}) {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  if (opaque) { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H); }

  // card body
  ctx.save();
  roundRect(ctx, 0, 0, W, H, 40);
  ctx.clip();
  ctx.fillStyle = C.paper;
  ctx.fillRect(0, 0, W, H);

  // header band
  const grad = ctx.createLinearGradient(0, 0, W, 0);
  grad.addColorStop(0, C.tealDeep);
  grad.addColorStop(1, C.teal);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, 104);
  drawShield(ctx, 74, 52, 56);
  ctx.fillStyle = "#fff";
  ctx.textAlign = "left";
  ctx.font = `700 38px ${SERIF}`;
  ctx.fillText("MediVault", 114, 65);
  ctx.textAlign = "right";
  ctx.font = `700 19px ${SANS}`;
  if ("letterSpacing" in ctx) ctx.letterSpacing = "3px";
  ctx.fillText("EMERGENCY MEDICAL ID", W - 48, 59);
  if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
  ctx.textAlign = "left";

  // ----- left column -----
  const x0 = 48;
  const maxW = 496;

  ctx.fillStyle = C.ink;
  const name = fitText(ctx, member.name || "", maxW, 46, 28, "700", SERIF);
  ctx.fillText(name, x0, 172);

  const meta = [member.age ? `Age ${member.age}` : "", member.gender || ""].filter(Boolean).join("  ·  ");
  if (meta) {
    ctx.fillStyle = C.muted;
    ctx.font = `500 24px ${SANS}`;
    ctx.fillText(meta, x0, 210);
  }

  // blood group badge
  label(ctx, "BLOOD GROUP", x0, 256);
  ctx.fillStyle = C.coral;
  roundRect(ctx, x0, 268, 150, 90, 20);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.font = `800 54px ${SANS}`;
  ctx.fillText(member.bloodGroup || "—", x0 + 75, 332);
  ctx.textAlign = "left";

  // allergies
  const ax = x0 + 150 + 28;
  label(ctx, "ALLERGIES", ax, 256);
  const none = !member.allergies?.length || member.allergies[0] === "None reported";
  const allergyText = none ? "No known allergies" : member.allergies.join(", ");
  ctx.fillStyle = none ? C.muted : C.coral;
  ctx.font = `700 24px ${SANS}`;
  wrapLines(ctx, allergyText, maxW - 150 - 28, 2).forEach((ln, i) => ctx.fillText(ln, ax, 296 + i * 32));

  // emergency contact
  const contact = member.contacts?.[0];
  label(ctx, "EMERGENCY CONTACT", x0, 412);
  if (contact) {
    ctx.fillStyle = C.ink;
    ctx.fillText(fitText(ctx, contact.name || "", maxW, 28, 20, "700", SANS), x0, 452);
    ctx.fillStyle = C.tealDeep;
    ctx.fillText(fitText(ctx, contact.phone || "", maxW, 32, 22, "800", SANS), x0, 494);
  } else {
    ctx.fillStyle = C.muted;
    ctx.font = `500 24px ${SANS}`;
    ctx.fillText("Not provided", x0, 452);
  }

  // ----- QR panel -----
  const P = 400;
  const px = W - 40 - P;
  const py = 124;
  ctx.fillStyle = "#fff";
  roundRect(ctx, px, py, P, P, 24);
  ctx.fill();
  ctx.strokeStyle = C.line;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Integer pixels per module keeps the code crisp and easy to scan when printed.
  const qr = QRCode.create(qrPayload, { errorCorrectionLevel: "L" });
  const modules = qr.modules.size + 4; // + quiet zone (margin 2 each side)
  const scale = Math.max(3, Math.floor((P - 28) / modules));
  const qrCanvas = document.createElement("canvas");
  await QRCode.toCanvas(qrCanvas, qrPayload, {
    scale, margin: 2, errorCorrectionLevel: "L",
    color: { dark: "#000000", light: "#ffffff" },
  });
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(qrCanvas, px + (P - qrCanvas.width) / 2, py + (P - qrCanvas.height) / 2);
  ctx.imageSmoothingEnabled = true;

  ctx.textAlign = "center";
  ctx.fillStyle = C.tealDeep;
  ctx.font = `700 17px ${SANS}`;
  if ("letterSpacing" in ctx) ctx.letterSpacing = "2px";
  ctx.fillText("SCAN IN AN EMERGENCY", px + P / 2, py + P + 28);
  if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";

  // ----- footer -----
  ctx.fillStyle = C.line;
  ctx.fillRect(48, 574, W - 96, 2);
  ctx.fillStyle = C.muted;
  ctx.font = `500 17px ${SANS}`;
  ctx.textAlign = "center";
  ctx.fillText("Not a government-issued ID  ·  Works offline: details are inside the QR", W / 2, 608);
  ctx.restore();

  // card outline
  ctx.strokeStyle = C.line;
  ctx.lineWidth = 3;
  roundRect(ctx, 1.5, 1.5, W - 3, H - 3, 38);
  ctx.stroke();

  return canvas;
}

export async function cardPreviewUrl(member, qrPayload) {
  const canvas = await renderIdCard(member, qrPayload);
  return canvas.toDataURL("image/png");
}

const safeName = (member) => String(member.name || "member").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "") || "member";

function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function downloadCardPng(member, qrPayload) {
  const canvas = await renderIdCard(member, qrPayload);
  const blob = await new Promise((res) => canvas.toBlob(res, "image/png"));
  saveBlob(blob, `MediVault-ID-${safeName(member)}.png`);
}

// Minimal single-page PDF: an A4 page with the card embedded as a JPEG at its
// real size (85.6 x 54 mm), so it can be printed and cut out.
function buildPdf(jpeg, imgW, imgH) {
  const enc = new TextEncoder();
  const parts = [];
  const offsets = [];
  let offset = 0;
  const push = (x) => {
    const bytes = typeof x === "string" ? enc.encode(x) : x;
    parts.push(bytes);
    offset += bytes.length;
  };

  const pageW = 595.28;
  const pageH = 841.89;
  const cardW = (85.6 / 25.4) * 72;
  const cardH = (54 / 25.4) * 72;
  const x = (pageW - cardW) / 2;
  const y = pageH - 72 - cardH;
  const content = `q ${cardW.toFixed(2)} 0 0 ${cardH.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm /Im0 Do Q`;

  push("%PDF-1.4\n");
  offsets[1] = offset; push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  offsets[2] = offset; push("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");
  offsets[3] = offset;
  push(`3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>\nendobj\n`);
  offsets[4] = offset;
  push(`4 0 obj\n<< /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj\n`);
  offsets[5] = offset;
  push(`5 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgW} /Height ${imgH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`);
  push(jpeg);
  push("\nendstream\nendobj\n");

  const xrefAt = offset;
  let xref = "xref\n0 6\n0000000000 65535 f \n";
  for (let i = 1; i <= 5; i++) xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  push(xref);
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`);

  return new Blob(parts, { type: "application/pdf" });
}

export async function downloadCardPdf(member, qrPayload) {
  const canvas = await renderIdCard(member, qrPayload, { opaque: true });
  const dataUrl = canvas.toDataURL("image/jpeg", 0.95);
  const bin = atob(dataUrl.split(",")[1]);
  const jpeg = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) jpeg[i] = bin.charCodeAt(i);
  saveBlob(buildPdf(jpeg, canvas.width, canvas.height), `MediVault-ID-${safeName(member)}.pdf`);
}
