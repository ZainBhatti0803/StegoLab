"""
Tests for the Flask API (app.py), using Flask's built-in test client:
no real server or browser is needed.
"""

import io

import pytest

from app import app
from test_stego_core import make_image


@pytest.fixture
def client():
    app.config["TESTING"] = True
    return app.test_client()


def upload(image_bytes, filename="photo.png", **fields):
    """Build a multipart form like the browser sends it."""
    return {"image": (io.BytesIO(image_bytes), filename), **fields}


def test_health(client):
    assert client.get("/api/health").get_json() == {"status": "ok"}


def test_capacity(client):
    res = client.post("/api/capacity", data=upload(make_image(100, 50)))
    assert res.status_code == 200
    body = res.get_json()
    assert body["width"] == 100 and body["height"] == 50
    assert body["max_chars"] > body["max_chars_encrypted"] > 0


def test_hide_returns_png_download(client):
    res = client.post("/api/hide", data=upload(make_image(), "cat.jpg", message="hi"))
    assert res.status_code == 200
    assert res.mimetype == "image/png"
    assert "cat_stego.png" in res.headers["Content-Disposition"]
    assert int(res.headers["X-Bits-Used"]) > 0


def test_full_round_trip_with_password(client):
    hidden = client.post("/api/hide", data=upload(make_image(), message="secret", password="pw"))
    stego = hidden.data

    # No password -> 401 password_required
    res = client.post("/api/reveal", data=upload(stego))
    assert res.status_code == 401
    assert res.get_json()["code"] == "password_required"

    # Wrong password -> 401 wrong_password
    res = client.post("/api/reveal", data=upload(stego, password="nope"))
    assert res.get_json()["code"] == "wrong_password"

    # Right password -> the message
    res = client.post("/api/reveal", data=upload(stego, password="pw"))
    assert res.status_code == 200
    assert res.get_json() == {"message": "secret", "encrypted": True}


def test_reveal_clean_image(client):
    res = client.post("/api/reveal", data=upload(make_image()))
    assert res.status_code == 404
    assert res.get_json()["code"] == "no_hidden_message"


def test_message_too_long(client):
    res = client.post("/api/hide", data=upload(make_image(10, 10), message="x" * 500))
    assert res.status_code == 400
    assert res.get_json()["code"] == "message_too_long"


def test_unsupported_extension(client):
    res = client.post("/api/capacity", data=upload(make_image(), "notes.txt"))
    assert res.status_code == 415
    assert res.get_json()["code"] == "unsupported_file"


def test_missing_image(client):
    res = client.post("/api/capacity", data={})
    assert res.status_code == 415


def test_file_too_large(client):
    big = b"0" * (11 * 1024 * 1024)
    res = client.post("/api/capacity", data=upload(big))
    assert res.status_code == 413
    assert res.get_json()["code"] == "file_too_large"


def test_analyze(client):
    res = client.post("/api/analyze", data=upload(make_image()))
    assert res.status_code == 200
    body = res.get_json()
    assert body["verdict"] in {"clean", "inconclusive", "likely_hidden", "hidden_message"}
    assert len(body["segments"]) == 50


def test_cors_allows_local_dev_server(client):
    res = client.post(
        "/api/capacity",
        data=upload(make_image()),
        headers={"Origin": "http://localhost:5173"},
    )
    assert res.headers.get("Access-Control-Allow-Origin") == "http://localhost:5173"
