"""
app.py
======
Flask web API for the Steganography Application.

Endpoints (all take a multipart form with an "image" file):
    POST /api/capacity   -> image size + how many characters fit
    POST /api/hide       -> stego image as a PNG download
    POST /api/reveal     -> {"message": ..., "encrypted": ...}
    POST /api/analyze    -> steganalysis report (chi-square attack)
    GET  /api/health     -> {"status": "ok"}  (used by hosting platforms)

Uploaded images are only kept in memory (file.read()) and are never written
to disk. That matters for a privacy tool.

Author: Zain Bhatti
"""

import io
import os

from flask import Flask, jsonify, request, send_file, send_from_directory
from flask_cors import CORS
from werkzeug.exceptions import HTTPException, RequestEntityTooLarge

import stego_core as core

# ----------------------------------------------------------------------------
# Setup
# ----------------------------------------------------------------------------

MAX_UPLOAD_MB = 10
ALLOWED_EXTENSIONS = {".png", ".jpg", ".jpeg", ".bmp"}

# If the React app has been built (npm run build), Flask can serve it too,
# so in production ONE server runs the whole website.
FRONTEND_DIST = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "frontend", "dist")

app = Flask(__name__, static_folder=None)

# Reject uploads bigger than 10 MB before they are read into memory.
app.config["MAX_CONTENT_LENGTH"] = MAX_UPLOAD_MB * 1024 * 1024
# Allow long text messages in the form too (Flask's default form limit is 500 KB).
app.config["MAX_FORM_MEMORY_SIZE"] = MAX_UPLOAD_MB * 1024 * 1024

# CORS = permission for a web page on ANOTHER address to call this API.
# Browsers block that by default. During development the React app runs on
# http://localhost:5173 and the API on :5000, which counts as "another address".
# For deployment, set ALLOWED_ORIGINS to your frontend URL, e.g.
#   ALLOWED_ORIGINS=https://my-stego.vercel.app
_origins_env = os.environ.get("ALLOWED_ORIGINS", "")
allowed_origins = [o.strip() for o in _origins_env.split(",") if o.strip()] or [
    r"http://localhost:\d+",
    r"http://127\.0\.0\.1:\d+",
]
CORS(
    app,
    resources={r"/api/*": {"origins": allowed_origins}},
    # Custom headers the browser is allowed to read from the /api/hide response.
    expose_headers=["X-Bits-Used", "X-Values-Changed", "X-Total-Values", "Content-Disposition"],
)


# ----------------------------------------------------------------------------
# Error handling: every error becomes JSON like {"error": "...", "code": "..."}
# The "code" lets the frontend react to specific errors, e.g. show the password
# field when the code is "password_required".
# ----------------------------------------------------------------------------

# exception class               -> (HTTP status, machine-readable code)
ERROR_MAP = {
    core.UnsupportedImageError: (415, "unsupported_file"),
    core.EmptyMessageError:     (400, "empty_message"),
    core.MessageTooLongError:   (400, "message_too_long"),
    core.NoHiddenMessageError:  (404, "no_hidden_message"),
    core.PasswordRequiredError: (401, "password_required"),
    core.WrongPasswordError:    (401, "wrong_password"),
}


def error_response(message: str, code: str, status: int):
    return jsonify({"error": message, "code": code}), status


@app.errorhandler(core.StegoError)
def handle_stego_error(err):
    status, code = ERROR_MAP.get(type(err), (400, "error"))
    return error_response(str(err), code, status)


@app.errorhandler(RequestEntityTooLarge)
def handle_too_large(_err):
    return error_response(f"File is too large. Maximum size is {MAX_UPLOAD_MB} MB.", "file_too_large", 413)


@app.errorhandler(HTTPException)
def handle_http_error(err):
    # Normal HTTP errors such as 404 Not Found or 405 Method Not Allowed.
    return error_response(err.description, "http_error", err.code)


@app.errorhandler(Exception)
def handle_unexpected(err):
    # Anything we did not expect: log the details for the developer, but never
    # leak internal details (stack traces) to the user.
    app.logger.exception("Unexpected error")
    return error_response("Something went wrong on the server.", "server_error", 500)


def read_uploaded_image() -> tuple[bytes, str]:
    """
    Get the uploaded file from the form field "image" and do a quick name check.
    (stego_core then checks the REAL file content, not just the name.)
    """
    file = request.files.get("image")
    if file is None or file.filename == "":
        raise core.UnsupportedImageError("No image uploaded.")

    extension = os.path.splitext(file.filename)[1].lower()
    if extension not in ALLOWED_EXTENSIONS:
        raise core.UnsupportedImageError("Unsupported file type. Use PNG, JPG, JPEG or BMP.")

    return file.read(), file.filename


# ----------------------------------------------------------------------------
# API endpoints
# ----------------------------------------------------------------------------

@app.get("/api/health")
def health():
    return jsonify({"status": "ok"})


@app.post("/api/capacity")
def capacity():
    """Form: image  ->  {width, height, capacity_bytes, max_chars, max_chars_encrypted}"""
    image_bytes, _ = read_uploaded_image()
    return jsonify(core.get_image_info(image_bytes))


@app.post("/api/hide")
def hide():
    """Form: image, message, password (optional)  ->  PNG file download"""
    image_bytes, filename = read_uploaded_image()
    message = request.form.get("message", "")
    password = request.form.get("password") or None   # "" counts as "no password"

    result = core.hide_message(image_bytes, message, password)

    base_name = os.path.splitext(os.path.basename(filename))[0]
    response = send_file(
        io.BytesIO(result["png"]),
        mimetype="image/png",
        as_attachment=True,
        download_name=f"{base_name}_stego.png",
    )
    # Extra numbers for the "proof" panel in the frontend.
    response.headers["X-Bits-Used"] = str(result["bits_used"])
    response.headers["X-Values-Changed"] = str(result["values_changed"])
    response.headers["X-Total-Values"] = str(result["total_values"])
    return response


@app.post("/api/reveal")
def reveal():
    """Form: image, password (optional)  ->  {message, encrypted}"""
    image_bytes, _ = read_uploaded_image()
    password = request.form.get("password") or None
    return jsonify(core.reveal_message(image_bytes, password))


@app.post("/api/analyze")
def analyze():
    """Form: image  ->  steganalysis report (see stego_core.analyze_image)"""
    image_bytes, _ = read_uploaded_image()
    return jsonify(core.analyze_image(image_bytes))


# ----------------------------------------------------------------------------
# Serve the built React app (only if frontend/dist exists)
# ----------------------------------------------------------------------------

@app.get("/")
@app.get("/<path:path>")
def frontend(path="index.html"):
    if not os.path.isdir(FRONTEND_DIST):
        # This port (5000) is only the API. During development the website
        # itself runs on the Vite dev server, so point the visitor there.
        return (
            "<body style='background:#08090b;color:#eef0f2;font-family:monospace;padding:40px'>"
            "<h2>StegoLab API is running &#10003;</h2>"
            "<p>This address (port 5000) is only the backend API.</p>"
            "<p>Open the website here: <a style='color:#c8ff3d' href='http://localhost:5173'>"
            "http://localhost:5173</a></p>"
            "<p style='color:#7d8590'>(If that page does not load, run <b>npm run dev</b> "
            "in the frontend folder.)</p></body>"
        )
    if os.path.isfile(os.path.join(FRONTEND_DIST, path)):
        return send_from_directory(FRONTEND_DIST, path)
    return send_from_directory(FRONTEND_DIST, "index.html")


if __name__ == "__main__":
    # debug=True auto-restarts when you edit code. Never use it in production.
    app.run(host="127.0.0.1", port=5000, debug=True)
