"""
Tests for stego_core.py   ->   run with:  python -m pytest
Images are generated in memory, so no test files are needed.
"""

import io

import numpy as np
import pytest
from PIL import Image

import stego_core as core


# ---------------------------------------------------------------- helpers

def make_image(width=120, height=80, fmt="PNG", mode="RGB", seed=1) -> bytes:
    """Create a random test image and return it as file bytes."""
    rng = np.random.default_rng(seed)
    channels = 4 if mode == "RGBA" else 3
    pixels = rng.integers(0, 256, size=(height, width, channels), dtype=np.uint8)
    out = io.BytesIO()
    Image.fromarray(pixels).save(out, format=fmt)
    return out.getvalue()


def make_even_image(width=200, height=200) -> bytes:
    """An image where every colour value is EVEN: perfect for the chi-square test,
    because the value pairs (2k, 2k+1) are completely unbalanced."""
    rng = np.random.default_rng(7)
    pixels = (rng.integers(0, 128, size=(height, width, 3)) * 2).astype(np.uint8)
    out = io.BytesIO()
    Image.fromarray(pixels).save(out, format="PNG")
    return out.getvalue()


def pixels_of(image_bytes: bytes) -> np.ndarray:
    return np.array(Image.open(io.BytesIO(image_bytes)).convert("RGB")).astype(int)


# ---------------------------------------------------------------- hide / reveal

def test_hide_and_reveal_without_password():
    stego = core.hide_message(make_image(), "Meet me at 7pm")["png"]
    result = core.reveal_message(stego)
    assert result == {"message": "Meet me at 7pm", "encrypted": False}


def test_hide_and_reveal_with_password():
    stego = core.hide_message(make_image(), "Top secret", password="s3cret!")["png"]
    result = core.reveal_message(stego, password="s3cret!")
    assert result == {"message": "Top secret", "encrypted": True}


def test_wrong_password_is_rejected():
    stego = core.hide_message(make_image(), "Top secret", password="right")["png"]
    with pytest.raises(core.WrongPasswordError):
        core.reveal_message(stego, password="wrong")


def test_encrypted_message_asks_for_password():
    stego = core.hide_message(make_image(), "Top secret", password="right")["png"]
    with pytest.raises(core.PasswordRequiredError):
        core.reveal_message(stego)


def test_password_is_ignored_for_plain_message():
    stego = core.hide_message(make_image(), "hello")["png"]
    assert core.reveal_message(stego, password="anything")["message"] == "hello"


def test_unicode_and_emoji_survive():
    text = "Salam دنیا 🔐 — ünïcødé"
    stego = core.hide_message(make_image(), text)["png"]
    assert core.reveal_message(stego)["message"] == text


def test_message_containing_old_end_marker():
    text = "price ##### 500"            # broke the old "#####" end-marker version
    stego = core.hide_message(make_image(), text)["png"]
    assert core.reveal_message(stego)["message"] == text


def test_message_too_long():
    with pytest.raises(core.MessageTooLongError):
        core.hide_message(make_image(10, 10), "x" * 1000)


def test_empty_message():
    with pytest.raises(core.EmptyMessageError):
        core.hide_message(make_image(), "")


# ---------------------------------------------------------------- capacity

def test_capacity_limits_are_exact():
    image = make_image(60, 40)
    info = core.get_image_info(image)
    assert (info["width"], info["height"]) == (60, 40)
    assert info["max_chars"] == 60 * 40 * 3 // 8 - core.HEADER_SIZE

    # Exactly max_chars fits, one more does not.
    core.hide_message(image, "a" * info["max_chars"])
    with pytest.raises(core.MessageTooLongError):
        core.hide_message(image, "a" * (info["max_chars"] + 1))

    # Same for the encrypted limit (checks the encrypted_size() formula).
    core.hide_message(image, "a" * info["max_chars_encrypted"], password="pw")
    with pytest.raises(core.MessageTooLongError):
        core.hide_message(image, "a" * (info["max_chars_encrypted"] + 1), password="pw")


def test_encrypted_size_formula_matches_real_output():
    for size in (0, 1, 15, 16, 17, 100, 1000):
        assert len(core.encrypt_bytes(b"x" * size, "pw")) == core.encrypted_size(size)


# ---------------------------------------------------------------- image handling

def test_pixels_change_by_at_most_one():
    original = make_image()
    result = core.hide_message(original, "invisible change")
    diff = np.abs(pixels_of(original) - pixels_of(result["png"]))
    assert diff.max() <= 1
    assert result["values_changed"] == int(np.count_nonzero(diff))
    assert result["bits_used"] == (core.HEADER_SIZE + len("invisible change")) * 8


def test_jpeg_input_gives_png_output():
    stego = core.hide_message(make_image(fmt="JPEG"), "from a jpg")["png"]
    assert Image.open(io.BytesIO(stego)).format == "PNG"
    assert core.reveal_message(stego)["message"] == "from a jpg"


def test_bmp_input_works():
    stego = core.hide_message(make_image(fmt="BMP"), "from a bmp")["png"]
    assert core.reveal_message(stego)["message"] == "from a bmp"


def test_transparency_is_preserved():
    original = make_image(mode="RGBA")
    stego = core.hide_message(original, "alpha safe")["png"]
    before = np.array(Image.open(io.BytesIO(original)))
    after = np.array(Image.open(io.BytesIO(stego)))
    assert after.shape[2] == 4
    assert np.array_equal(before[:, :, 3], after[:, :, 3])     # alpha untouched
    assert core.reveal_message(stego)["message"] == "alpha safe"


def test_clean_image_has_no_message():
    with pytest.raises(core.NoHiddenMessageError):
        core.reveal_message(make_image())


def test_unsupported_format_is_rejected():
    with pytest.raises(core.UnsupportedImageError):
        core.get_image_info(make_image(fmt="GIF"))


def test_garbage_bytes_are_rejected():
    with pytest.raises(core.UnsupportedImageError):
        core.get_image_info(b"definitely not an image")


# ---------------------------------------------------------------- analyze

def test_analyze_clean_image():
    report = core.analyze_image(make_even_image())
    assert report["verdict"] == "clean"
    assert report["signature"]["found"] is False
    assert max(report["segments"]) < 0.1


def test_analyze_detects_full_hidden_message():
    image = make_even_image()
    limit = core.get_image_info(image)["max_chars_encrypted"]
    stego = core.hide_message(image, "a" * limit, password="pw")["png"]

    report = core.analyze_image(stego)
    assert report["verdict"] == "hidden_message"
    assert report["signature"] == {
        "found": True, "encrypted": True, "payload_bytes": core.encrypted_size(limit),
    }
    assert min(report["segments"]) > 0.5           # every slice looks embedded
    assert report["suspicious_ratio"] == 1.0


def test_analyze_finds_partial_message_at_start():
    image = make_even_image()
    half = core.get_image_info(image)["max_chars_encrypted"] // 2
    stego = core.hide_message(image, "a" * half, password="pw")["png"]
    report = core.analyze_image(stego)
    assert report["segments"][0] > 0.9             # start: embedded
    assert report["segments"][-1] < 0.1            # end: untouched
    assert 0.3 < report["suspicious_ratio"] < 0.7
