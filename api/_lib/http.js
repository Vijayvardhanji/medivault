// Small helpers shared by the serverless functions.

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Wraps a handler: method allow-list + uniform JSON error responses.
export function route(methods, fn) {
  return async function handler(req, res) {
    res.setHeader("Cache-Control", "no-store");
    if (!methods.includes(req.method)) {
      res.setHeader("Allow", methods.join(", "));
      res.status(405).json({ error: "Method not allowed" });
      return;
    }
    try {
      await fn(req, res);
    } catch (e) {
      const status = e instanceof HttpError ? e.status : e.status || 500;
      if (status >= 500) console.error(e);
      res.status(status).json({
        error: status >= 500 && !(e instanceof HttpError)
          ? "Something went wrong on the server."
          : e.message,
      });
    }
  };
}

export function parseCookies(req) {
  const out = {};
  const header = req.headers.cookie || "";
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

export function body(req) {
  const b = req.body;
  if (!b) return {};
  if (typeof b === "string") {
    try {
      return JSON.parse(b);
    } catch {
      throw new HttpError(400, "Invalid JSON body.");
    }
  }
  return b;
}
