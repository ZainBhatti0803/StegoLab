/*
  password.js: a simple password strength estimate, and how long a brute-force
  attack would take with and without PBKDF2. This is a teaching tool: it
  shows WHY key stretching (PBKDF2) matters.

  Entropy estimate: length x log2(size of the character pool). This is
  optimistic for dictionary words ("password123" scores better than it should),
  so the UI calls it an estimate.
*/

// A rough attacker: one high-end GPU computing ~10 billion SHA-256 hashes per second.
const HASHES_PER_SECOND = 1e10;
const PBKDF2_ITERATIONS = 600_000; // same as backend/stego_core.py

export function passwordEntropy(password) {
  if (!password) return 0;
  let pool = 0;
  if (/[a-z]/.test(password)) pool += 26;
  if (/[A-Z]/.test(password)) pool += 26;
  if (/[0-9]/.test(password)) pool += 10;
  if (/[^a-zA-Z0-9]/.test(password)) pool += 33;
  return Math.round(password.length * Math.log2(pool));
}

export function strengthLabel(bits) {
  if (bits === 0) return { label: "None", level: 0 };
  if (bits < 28) return { label: "Very weak", level: 1 };
  if (bits < 40) return { label: "Weak", level: 2 };
  if (bits < 60) return { label: "Fair", level: 3 };
  if (bits < 80) return { label: "Strong", level: 4 };
  return { label: "Very strong", level: 5 };
}

/** Seconds to try half of all possible passwords (the average case). */
function crackSeconds(bits, hashesPerGuess) {
  return Math.pow(2, bits - 1) / (HASHES_PER_SECOND / hashesPerGuess);
}

function superscript(number) {
  const digits = "⁰¹²³⁴⁵⁶⁷⁸⁹";
  return String(number)
    .split("")
    .map((d) => digits[Number(d)])
    .join("");
}

export function humanTime(seconds) {
  if (seconds < 1) return "instantly";
  const units = [
    ["year", 31_536_000],
    ["day", 86_400],
    ["hour", 3_600],
    ["minute", 60],
    ["second", 1],
  ];
  for (const [name, size] of units) {
    if (seconds >= size) {
      const value = seconds / size;
      // Huge numbers as a power of ten, e.g. "10¹⁸ years".
      if (name === "year" && value >= 1e6) return `10${superscript(Math.floor(Math.log10(value)))} years`;
      const rounded = Math.round(value);
      return `${rounded.toLocaleString()} ${name}${rounded === 1 ? "" : "s"}`;
    }
  }
  return "instantly";
}

export function crackTimes(password) {
  const bits = passwordEntropy(password);
  return {
    bits,
    ...strengthLabel(bits),
    plainSha256: humanTime(crackSeconds(bits, 1)),
    withPbkdf2: humanTime(crackSeconds(bits, PBKDF2_ITERATIONS)),
  };
}
