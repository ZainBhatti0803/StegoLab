"""
stego_core.py
=============
Core logic for the Steganography Application.

  * LSB (Least Significant Bit) steganography: hides bytes inside the pixels of an image.
  * Optional password encryption: Fernet (AES + HMAC) with a key derived by PBKDF2.
  * Steganalysis: a chi-square test that detects LSB hiding (the "Analyze" tab).

This file has NO web code in it. It only works with raw bytes, so it can be used
from the Flask API (app.py), from tests, or from any other program.

Author: Zain Bhatti

-------------------------------------------------------------------------------
PAYLOAD FORMAT (what actually gets written into the image)
-------------------------------------------------------------------------------

    +---------+--------+-----------+----------------------------+
    |  MAGIC  |  FLAG  |  LENGTH   |  DATA                      |
    | 4 bytes | 1 byte | 4 bytes   |  LENGTH bytes              |
    | "STG1"  | 0 / 1  | big-endian|                            |
    +---------+--------+-----------+----------------------------+

    MAGIC  - the fixed text "STG1". When revealing, if the first 4 bytes are not
             "STG1", we know the image does not contain a message made by this app.
    FLAG   - 0 = DATA is the plain UTF-8 message
             1 = DATA is encrypted: [16-byte random salt][raw Fernet token]
             This is how "reveal" knows whether it must ask for a password.
    LENGTH - how many bytes of DATA follow, so we know exactly where to stop
             reading. (The old version used an end marker "#####", which broke
             if the message itself contained "#####".)
"""

import base64
import io
import math
import os
import struct

import numpy as np
from PIL import Image
from cryptography.fernet import Fernet, InvalidToken
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC


# ============================================================================
# Constants
# ============================================================================

MAGIC = b"STG1"                 # 4-byte "signature" of our payload
FLAG_PLAIN = 0
FLAG_ENCRYPTED = 1

# ">4sBI" = big-endian: 4-byte string, 1 unsigned byte, 4-byte unsigned int
HEADER_FORMAT = ">4sBI"
HEADER_SIZE = struct.calcsize(HEADER_FORMAT)   # = 9 bytes

SALT_SIZE = 16                  # random bytes mixed into the password before hashing
PBKDF2_ITERATIONS = 600_000     # OWASP recommendation for PBKDF2-HMAC-SHA256

# Pillow's .format value for each file type we accept.
# "MPO" is what many phone cameras produce; it is a JPEG with extra data.
ALLOWED_FORMATS = {"PNG", "JPEG", "MPO", "BMP"}

# Protects the server from huge images (e.g. a tiny PNG that is 30000x30000 pixels
# and would need gigabytes of RAM once decoded).
MAX_PIXELS = 40_000_000


# ============================================================================
# Errors
# ============================================================================
# Each problem gets its own exception class, so the Flask API can turn each one
# into a clear JSON error message with the right HTTP status code.

class StegoError(Exception):
    """Base class for every error this module raises on purpose."""


class UnsupportedImageError(StegoError):
    pass


class EmptyMessageError(StegoError):
    pass


class MessageTooLongError(StegoError):
    pass


class NoHiddenMessageError(StegoError):
    pass


class PasswordRequiredError(StegoError):
    pass


class WrongPasswordError(StegoError):
    pass


# ============================================================================
# Encryption layer
# ============================================================================

def _key_from_password(password: str, salt: bytes) -> bytes:
    """
    Turn a human password into a 32-byte key that Fernet can use.

    WHY PBKDF2 and not plain SHA-256 (as in the old version)?
      * SHA-256 is designed to be FAST. An attacker can try billions of
        passwords per second against it.
      * PBKDF2 runs the hash 600,000 times, which makes every guess 600,000x
        slower for the attacker (and still takes well under a second for us).
      * The random SALT means the same password gives a DIFFERENT key in every
        image, so attackers cannot use precomputed tables ("rainbow tables").

    The salt is not secret. We store it next to the ciphertext in the payload,
    because we need the exact same salt again to rebuild the key when revealing.
    """
    kdf = PBKDF2HMAC(
        algorithm=hashes.SHA256(),
        length=32,
        salt=salt,
        iterations=PBKDF2_ITERATIONS,
    )
    raw_key = kdf.derive(password.encode("utf-8"))
    # Fernet expects the key as URL-safe base64 text.
    return base64.urlsafe_b64encode(raw_key)


def encrypt_bytes(data: bytes, password: str) -> bytes:
    """
    Encrypt data with a password. Returns: salt (16 bytes) + raw Fernet token.

    Fernet = AES-128 encryption + an HMAC-SHA256 "tamper seal". Because of the
    seal, a wrong password (or a modified image) is always DETECTED instead of
    silently producing garbage text.

    Fernet gives its token as base64 TEXT. We decode it back to raw bytes
    before hiding, because:
      * it is 25% smaller (base64 turns every 3 bytes into 4), so more fits;
      * raw ciphertext is truly random, so it leaves no pattern in the image.
    """
    salt = os.urandom(SALT_SIZE)                    # new random salt every time
    token = Fernet(_key_from_password(password, salt)).encrypt(data)
    return salt + base64.urlsafe_b64decode(token)


def decrypt_bytes(blob: bytes, password: str) -> bytes:
    """Reverse of encrypt_bytes(). Raises WrongPasswordError if the password is wrong."""
    salt, raw_token = blob[:SALT_SIZE], blob[SALT_SIZE:]
    token = base64.urlsafe_b64encode(raw_token)     # Fernet expects base64 again
    try:
        return Fernet(_key_from_password(password, salt)).decrypt(token)
    except InvalidToken:
        # The HMAC check failed: either the password is wrong or the data was changed.
        raise WrongPasswordError("Wrong password, or the image was modified after hiding.")


def encrypted_size(plain_size: int) -> int:
    """
    How many bytes the DATA section takes after encrypting `plain_size` bytes.
    Used to tell the user how much they can hide when a password is set.
    (The frontend has the same formula in src/lib/payload.js for the live capacity bar.)

    salt (16) + raw Fernet token, which is:
        version (1) + timestamp (8) + IV (16) + AES ciphertext + HMAC (32)
    AES works in 16-byte blocks and always adds padding (1 to 16 bytes).
    """
    ciphertext = (plain_size // 16 + 1) * 16
    return SALT_SIZE + 1 + 8 + 16 + ciphertext + 32


# ============================================================================
# Image helpers
# ============================================================================

def _open_image(image_bytes: bytes) -> Image.Image:
    """
    Open an uploaded image from memory (it is never saved to disk) and check that
    it is a type we support.

    We check the REAL file content (Pillow's .format), not the file extension,
    because anyone can rename virus.exe to photo.png.
    """
    try:
        img = Image.open(io.BytesIO(image_bytes))
    except Exception:
        raise UnsupportedImageError("This file is not a valid image. Use PNG, JPG, JPEG or BMP.")

    if img.format not in ALLOWED_FORMATS:
        raise UnsupportedImageError(
            f"Unsupported image type ({img.format}). Use PNG, JPG, JPEG or BMP."
        )

    width, height = img.size
    if width * height > MAX_PIXELS:
        raise UnsupportedImageError(
            f"Image is too large ({width}x{height}). Maximum is {MAX_PIXELS:,} pixels."
        )

    # Convert every image to plain 8-bit RGB (or RGBA if it has transparency),
    # so the rest of the code only has to handle one layout:
    # 3 (or 4) numbers from 0-255 per pixel.
    has_alpha = img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info)
    return img.convert("RGBA" if has_alpha else "RGB")


def _rgb_values(img: Image.Image) -> np.ndarray:
    """
    All colour values of the image as ONE flat row:  [R, G, B, R, G, B, ...]
    The alpha (transparency) channel is skipped on purpose: changing it can
    make edits visible.
    """
    return np.array(img)[:, :, :3].reshape(-1)


def _capacity_from_size(width: int, height: int) -> int:
    """
    How many payload bytes fit into an image of this size, not counting the header.

    Every pixel has 3 colour values (R, G, B), and each value stores 1 bit,
    so 1 pixel = 3 bits and 8 bits = 1 byte.
    """
    total_bits = width * height * 3
    return total_bits // 8 - HEADER_SIZE


def get_image_info(image_bytes: bytes) -> dict:
    """Return image dimensions and how many characters (bytes) it can hide."""
    img = _open_image(image_bytes)
    width, height = img.size
    capacity = max(0, _capacity_from_size(width, height))

    # With encryption, the data grows (salt + IV + padding + HMAC), so fewer
    # characters fit. Find the largest message size whose encrypted form still fits.
    max_encrypted = 0
    if capacity >= encrypted_size(0):
        max_encrypted = capacity                              # start too high...
        while max_encrypted > 0 and encrypted_size(max_encrypted) > capacity:
            max_encrypted -= 1                                # ...and step down

    return {
        "width": width,
        "height": height,
        "capacity_bytes": capacity,           # room for the DATA section
        "max_chars": capacity,                # without password (1 ASCII char = 1 byte)
        "max_chars_encrypted": max_encrypted, # with password
    }


# ============================================================================
# Hide (encode)
# ============================================================================

def hide_message(image_bytes: bytes, message: str, password: str | None = None) -> dict:
    """
    Hide `message` inside the image.

    If `password` is given (not empty), the message is encrypted first.

    Returns a dict:
        png             - the new image as PNG bytes
        bits_used       - how many bits were written into the image
        values_changed  - how many colour values actually changed (by exactly 1)
        total_values    - how many colour values the image has in total
    """
    if not message:
        raise EmptyMessageError("Message is empty.")

    img = _open_image(image_bytes)
    width, height = img.size

    # ---- 1. Build the payload: header + data --------------------------------
    # UTF-8 turns text into bytes and supports every language and emoji.
    # (The old version used chr()/ord(), which broke on non-English text.)
    data = message.encode("utf-8")
    flag = FLAG_PLAIN
    if password:
        data = encrypt_bytes(data, password)
        flag = FLAG_ENCRYPTED

    capacity = _capacity_from_size(width, height)
    if len(data) > capacity:
        info = get_image_info(image_bytes)
        limit = info["max_chars_encrypted"] if password else info["max_chars"]
        raise MessageTooLongError(
            f"Message too long for this image. It can hold about {limit} characters"
            f"{' with a password' if password else ''}. Use a shorter message or a bigger image."
        )

    header = struct.pack(HEADER_FORMAT, MAGIC, flag, len(data))
    payload = header + data

    # ---- 2. Turn the payload into a list of bits ------------------------------
    # np.unpackbits turns every byte into its 8 bits, e.g. 72 ('H') -> 0,1,0,0,1,0,0,0
    bits = np.unpackbits(np.frombuffer(payload, dtype=np.uint8))

    # ---- 3. Write the bits into the pixels ---------------------------------
    pixels = np.array(img)                     # shape (height, width, 3 or 4)
    rgb = pixels[:, :, :3].reshape(-1)         # flat [R, G, B, R, G, B, ...]
    original = rgb.copy()                      # kept only to count changes

    # THE LSB TRICK, for each colour value:
    #   value & 0b11111110  -> clears the last bit (e.g. 1011010[1] -> 1011010[0])
    #   ... | bit           -> puts our message bit there
    # The value changes by at most 1 (e.g. red 181 -> 180). The human eye cannot
    # see that difference, so the image looks identical.
    n = len(bits)
    rgb[:n] = (rgb[:n] & 0b11111110) | bits

    pixels[:, :, :3] = rgb.reshape(height, width, 3)

    # ---- 4. Save as PNG -------------------------------------------------------
    # Always PNG: it is LOSSLESS, so every bit survives. JPEG compression would
    # change pixel values slightly and destroy the hidden message.
    # fromarray() sees shape (h, w, 3) -> RGB, or (h, w, 4) -> RGBA.
    out = io.BytesIO()
    Image.fromarray(pixels).save(out, format="PNG")

    return {
        "png": out.getvalue(),
        "bits_used": int(n),
        # On average only HALF the values change: if the last bit already equals
        # our message bit, nothing needs to change.
        "values_changed": int(np.count_nonzero(original != rgb)),
        "total_values": int(rgb.size),
    }


# ============================================================================
# Reveal (decode)
# ============================================================================

def _read_bytes(rgb: np.ndarray, start_byte: int, count: int) -> bytes:
    """Read `count` hidden bytes, starting at byte number `start_byte`."""
    lsbs = rgb[start_byte * 8:(start_byte + count) * 8] & 1   # keep only the last bit
    return np.packbits(lsbs).tobytes()                         # 8 bits -> 1 byte


def _extract_payload(img: Image.Image) -> tuple[int, bytes]:
    """
    Read the header and data from the image WITHOUT decrypting.
    Returns (flag, data). Raises NoHiddenMessageError if nothing is there.
    """
    rgb = _rgb_values(img)
    capacity = _capacity_from_size(*img.size)
    if capacity < 0:
        raise NoHiddenMessageError("No hidden message found in this image.")

    magic, flag, length = struct.unpack(HEADER_FORMAT, _read_bytes(rgb, 0, HEADER_SIZE))

    # Normal photos have random last bits, so the chance of them spelling "STG1"
    # by accident is about 1 in 4 billion.
    if magic != MAGIC or flag not in (FLAG_PLAIN, FLAG_ENCRYPTED) or length > capacity:
        raise NoHiddenMessageError(
            "No hidden message found in this image. (If it was saved as JPG or "
            "edited after hiding, the hidden bits were destroyed.)"
        )

    return flag, _read_bytes(rgb, HEADER_SIZE, length)


def reveal_message(image_bytes: bytes, password: str | None = None) -> dict:
    """
    Extract the hidden message.

    Returns {"message": str, "encrypted": bool}.
    Raises PasswordRequiredError if the message is encrypted and no password was given.
    """
    flag, data = _extract_payload(_open_image(image_bytes))

    if flag == FLAG_ENCRYPTED:
        if not password:
            raise PasswordRequiredError("This message is password-protected. Please enter the password.")
        data = decrypt_bytes(data, password)

    try:
        message = data.decode("utf-8")
    except UnicodeDecodeError:
        raise NoHiddenMessageError("The hidden data is corrupted and cannot be read.")

    return {"message": message, "encrypted": flag == FLAG_ENCRYPTED}


# ============================================================================
# Analyze (steganalysis): can we DETECT hidden data without knowing anything?
# ============================================================================
#
# The chi-square attack (Westfeld & Pfitzmann, 1999) in simple words:
#
#   Colour values come in "pairs" that differ only in the last bit:
#   (0,1), (2,3), (4,5) ... (254,255).
#
#   * In a NORMAL photo, the two values of a pair appear a different number of
#     times. For example, there might be 900 pixels with red = 180 but only
#     700 with red = 181.
#   * LSB hiding overwrites the last bit with message bits, which look random
#     (especially if encrypted). That pushes both values of every pair towards
#     the SAME count, for example 800 and 800.
#
#   The chi-square test measures how "equal" the pairs are. We turn that into a
#   probability between 0 and 1:
#     close to 1 -> pairs are suspiciously equal -> hidden data is likely
#     close to 0 -> looks like a normal image
#
#   This app writes bits from the START of the image, so we test the image in
#   slices and show WHERE the suspicious area is.
#
#   Note: very noisy or artificial images can give false alarms. That is why
#   the result is a probability, not proof.

ANALYZE_SEGMENTS = 50


def _chi_square_p_value(chi2: float, degrees: int) -> float:
    """
    P-value of a chi-square statistic (the probability that pairs are this equal
    by chance alone). Uses the Wilson-Hilferty approximation, which is accurate
    for our large sample sizes and needs only the standard library (no SciPy).
    """
    if degrees <= 0:
        return 0.0
    k = degrees
    z = ((chi2 / k) ** (1 / 3) - (1 - 2 / (9 * k))) / math.sqrt(2 / (9 * k))
    return 0.5 * math.erfc(z / math.sqrt(2))      # = 1 - normal CDF(z)


def _lsb_embedding_probability(values: np.ndarray) -> float:
    """Chi-square attack on one slice of colour values (see explanation above)."""
    counts = np.bincount(values, minlength=256).astype(np.float64)
    even, odd = counts[0::2], counts[1::2]          # count of 0,2,4.. and 1,3,5..
    expected = (even + odd) / 2                     # what a "perfectly hidden" image would have
    usable = expected > 4                           # ignore pairs with too few samples
    if usable.sum() < 2:
        return 0.0
    chi2 = float(np.sum((even[usable] - expected[usable]) ** 2 / expected[usable]))
    return _chi_square_p_value(chi2, int(usable.sum()) - 1)


def analyze_image(image_bytes: bytes) -> dict:
    """
    Look for hidden data in an image in two ways:
      1. Our own "STG1" signature (definite answer for images made by this app).
      2. The chi-square attack (statistical answer for ANY sequential LSB tool).
    """
    img = _open_image(image_bytes)
    rgb = _rgb_values(img)

    # --- 1. Signature check ---
    signature = {"found": False, "encrypted": False, "payload_bytes": 0}
    try:
        flag, data = _extract_payload(img)
        signature = {"found": True, "encrypted": flag == FLAG_ENCRYPTED, "payload_bytes": len(data)}
    except NoHiddenMessageError:
        pass

    # --- 2. Chi-square on each slice of the image ---
    segments = [
        round(_lsb_embedding_probability(chunk), 4)
        for chunk in np.array_split(rgb, ANALYZE_SEGMENTS)
        if chunk.size > 0
    ]

    # Share of the image whose last bits look embedded.
    suspicious = sum(1 for p in segments if p >= 0.5)
    suspicious_ratio = suspicious / len(segments) if segments else 0.0

    if signature["found"]:
        verdict = "hidden_message"
    elif segments and segments[0] >= 0.9:
        verdict = "likely_hidden"
    elif segments and segments[0] >= 0.5:
        verdict = "inconclusive"
    else:
        verdict = "clean"

    width, height = img.size
    return {
        "width": width,
        "height": height,
        "verdict": verdict,
        "signature": signature,
        "segments": segments,                         # probability per slice, 0..1
        "suspicious_ratio": round(suspicious_ratio, 4),
        "lsb_ones_ratio": round(float(np.mean(rgb & 1)), 4),   # ~0.5 is typical either way
    }
