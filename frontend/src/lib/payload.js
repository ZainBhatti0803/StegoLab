/*
  payload.js: the same size maths as backend/stego_core.py, so the capacity
  bar can update LIVE while typing without asking the server every keystroke.

  Payload = MAGIC "STG1" (4) + FLAG (1) + LENGTH (4) + DATA
  DATA    = UTF-8 text                         (no password)
          = salt (16) + raw Fernet token       (with password)
*/
export const HEADER_SIZE = 9;
export const SALT_SIZE = 16;

const encoder = new TextEncoder();

/** Bytes of text in UTF-8. "a" = 1 byte, "é" = 2 bytes, "🔐" = 4 bytes. */
export function utf8Length(text) {
  return encoder.encode(text).length;
}

/** Size of the DATA section after Fernet encryption (mirror of encrypted_size in Python). */
export function encryptedSize(plainSize) {
  const ciphertext = (Math.floor(plainSize / 16) + 1) * 16; // AES blocks incl. padding
  return SALT_SIZE + 1 + 8 + 16 + ciphertext + 32; // salt + version + time + IV + data + HMAC
}

/** How many bytes of DATA this message will need. */
export function dataSize(message, encrypted) {
  const plain = utf8Length(message);
  return encrypted ? encryptedSize(plain) : plain;
}

/** First bytes of a message as binary rows, for the live "bit preview". */
export function previewBytes(message, count = 4) {
  const bytes = encoder.encode(message).slice(0, count);
  return Array.from(bytes, (byte) => ({
    byte,
    hex: byte.toString(16).padStart(2, "0").toUpperCase(),
    bits: byte.toString(2).padStart(8, "0"),
  }));
}

export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}
