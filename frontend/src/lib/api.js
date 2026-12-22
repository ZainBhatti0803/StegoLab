/*
  api.js: every call to the Flask backend lives here.

  In development the Vite proxy forwards /api/... to http://127.0.0.1:5000,
  so API_BASE is just "". For deployment you can set VITE_API_URL in a
  .env file (e.g. VITE_API_URL=https://my-api.onrender.com).
*/
const API_BASE = import.meta.env.VITE_API_URL ?? "";

// An error from the API, with the machine-readable `code` the backend sends
// (e.g. "password_required"), so components can react to specific errors.
export class ApiError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

async function post(path, fields) {
  // FormData = the same format a normal HTML <form> with a file upload sends.
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined && value !== null && value !== "") form.append(key, value);
  }

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, { method: "POST", body: form });
  } catch {
    throw new ApiError("Cannot reach the server. Is the Flask backend running?", "network");
  }

  if (!response.ok) {
    // The backend always answers errors with JSON {error, code}.
    const body = await response.json().catch(() => ({}));
    throw new ApiError(body.error || `Request failed (${response.status})`, body.code || "error");
  }
  return response;
}

/** -> { width, height, capacity_bytes, max_chars, max_chars_encrypted } */
export async function getCapacity(image) {
  return (await post("/api/capacity", { image })).json();
}

/** -> { blob, filename, stats: { bitsUsed, valuesChanged, totalValues } } */
export async function hideMessage(image, message, password) {
  const response = await post("/api/hide", { image, message, password });

  // The file name comes from the Content-Disposition header: attachment; filename=cat_stego.png
  const disposition = response.headers.get("Content-Disposition") || "";
  const filename = disposition.match(/filename="?([^"]+)"?/)?.[1] || "stego.png";

  return {
    blob: await response.blob(),
    filename,
    stats: {
      bitsUsed: Number(response.headers.get("X-Bits-Used")),
      valuesChanged: Number(response.headers.get("X-Values-Changed")),
      totalValues: Number(response.headers.get("X-Total-Values")),
    },
  };
}

/** -> { message, encrypted } */
export async function revealMessage(image, password) {
  return (await post("/api/reveal", { image, password })).json();
}

/** -> { verdict, signature, segments, suspicious_ratio, ... } */
export async function analyzeImage(image) {
  return (await post("/api/analyze", { image })).json();
}
