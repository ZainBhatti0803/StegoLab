# StegoLab: Hide messages in plain sight

A web application that hides secret text messages **inside images** using **LSB (Least Significant Bit) steganography**, with optional **password encryption**, and a built-in **steganalysis** tool that can detect hidden data.

Built as a Cybersecurity course portfolio project.

**🔗 Live demo: [zainbhatti0803.pythonanywhere.com](https://zainbhatti0803.pythonanywhere.com)**
(Free hosting: the first request after a quiet period can take a few seconds.)

> **Steganography** hides the *existence* of a message. **Cryptography** hides its *meaning*. StegoLab does both.

---

## Screenshots

**Hide:** pick a cover image, type a message, and see exactly which bytes go into the pixels.

![Hide tab](docs/hide.png)

**Proof:** the original and the stego image side by side. Each colour value changes by at most 1.

![Spot the difference](docs/compare.png)

**Reveal:** load the stego PNG and get the message back.

![Reveal tab](docs/reveal.png)

**Analyze:** detect hidden data with the STG1 signature check and a chi-square test.

![Analyze tab](docs/analyze.png)

---

## Features

**Hide**
- Drag & drop, click, or paste (`Ctrl+V`) an image: PNG, JPG, JPEG or BMP (max 10 MB)
- Live capacity bar: characters used vs. available, updated on every keystroke
- Live **payload map**: shows the exact header, salt and data bytes that will be written
- Optional password with show/hide toggle and a **strength meter** that compares brute-force time with plain SHA-256 vs. PBKDF2
- Output is always a lossless **PNG** download

**Proof that it worked**
- **Side by side**: the original and stego images look identical
- **LSB plane**: only the last bit of every colour value, made visible
- **Difference map**: every changed pixel glows green
- **Pixel microscope**: move over any pixel to see its R, G, B values in binary, before and after (e.g. `10110101 → 10110100`)
- Stats: bits written, values changed, maximum change (±1)

**Reveal**
- Asks for a password **only if the message is encrypted** (read from the payload header)
- Clear errors for a wrong password or no hidden message
- Copy-to-clipboard button

**Analyze (steganalysis)**
- Detects this app's `STG1` signature
- Runs a **chi-square attack** (Westfeld & Pfitzmann, 1999) on 50 slices of the image and shows a probability chart plus an overlay of the suspicious area
- Works on any image, without a password

**Other**
- Images are processed **in memory only**: uploads are never saved to disk
- Clear JSON error messages with machine-readable codes
- Fully responsive (mobile + desktop), toast notifications, loading states
- 32 automated backend tests (pytest)

---

## Tech stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19, Vite, Tailwind CSS v4, Motion (animations), Sonner (toasts), Lucide (icons), Canvas API |
| Backend | Python, Flask, Flask-CORS |
| Image processing | Pillow, NumPy |
| Cryptography | `cryptography`: PBKDF2-HMAC-SHA256 + Fernet (AES-128-CBC + HMAC-SHA256) |
| Testing | pytest |

---

## Folder structure

```
StegoLab/
├── start.ps1                # one-command start (see "Setup & run")
├── start.bat                # double-click version of start.ps1
├── backend/
│   ├── app.py               # Flask API: /api/capacity, /api/hide, /api/reveal, /api/analyze
│   ├── stego_core.py        # All the logic: LSB, payload format, encryption, steganalysis
│   ├── requirements.txt
│   ├── pytest.ini
│   └── tests/
│       ├── test_stego_core.py   # logic tests
│       └── test_api.py          # API tests
├── frontend/
│   ├── index.html
│   ├── vite.config.js       # dev server + /api proxy to Flask
│   ├── package.json
│   └── src/
│       ├── App.jsx          # page layout + tabs
│       ├── index.css        # design tokens (colours, fonts) + global styles
│       ├── lib/
│       │   ├── api.js           # all fetch() calls to the backend
│       │   ├── payload.js       # payload size maths (mirrors the backend)
│       │   ├── imageTools.js    # Canvas helpers: LSB plane, difference map
│       │   ├── password.js      # strength + brute-force time estimate
│       │   └── useObjectUrl.js  # show a File/Blob in an <img>
│       └── components/
│           ├── Hero.jsx, HowItWorks.jsx
│           ├── HidePanel.jsx, RevealPanel.jsx, AnalyzePanel.jsx
│           ├── CompareViewer.jsx    # side by side / LSB / difference + pixel microscope
│           ├── PayloadMeter.jsx     # capacity bar + payload map
│           ├── Dropzone.jsx, PasswordField.jsx, ui.jsx
├── README.md
└── .gitignore
```

---

## How it works

### 1. A picture is just numbers
Every pixel has three colour values (Red, Green, Blue), each a number from 0 to 255 stored as 8 bits:
`R = 181 = 1011010`**`1`**

### 2. LSB embedding
The **last bit** (least significant bit) only changes the value by 1. We replace it with one bit of our message:

```
181 = 1011010[1]  ->  1011010[0] = 180     (an invisible change)
```

In code (`stego_core.py`):
```python
rgb[:n] = (rgb[:n] & 0b11111110) | bits   # clear the last bit, then put the message bit there
```
Each pixel holds 3 bits (R, G, B), so an image can hold `width × height × 3 / 8` bytes.

### 3. Payload format
Before the message, a 9-byte header is written so the app can find and read it again:

```
+---------+--------+-----------+-------------------------------------------+
|  MAGIC  |  FLAG  |  LENGTH   |  DATA                                     |
| "STG1"  | 0 / 1  | 4 bytes   |  0: UTF-8 text                            |
| 4 bytes | 1 byte | big-endian|  1: salt (16 bytes) + raw Fernet token    |
+---------+--------+-----------+-------------------------------------------+
```
- **MAGIC** tells us whether there is a message at all.
- **FLAG** tells Reveal whether to ask for a password.
- **LENGTH** tells us exactly where to stop reading.

### 4. Encryption (optional)
1. A random 16-byte **salt** is generated.
2. **PBKDF2-HMAC-SHA256** runs the password + salt through 600,000 iterations to create a 256-bit key. This makes every password guess about 600,000× slower for an attacker, and the salt defeats precomputed rainbow tables.
3. **Fernet** encrypts the message with **AES-128** and seals it with an **HMAC-SHA256**. A wrong password is always detected and never produces garbage text.

### 5. Why the output is always PNG
PNG is **lossless**: every bit is kept exactly. JPG compression changes pixel values slightly and destroys the hidden bits. For the same reason, don't send the stego image through WhatsApp or Instagram, which recompress images. Send it as a file or document instead.

### 6. Detection: the chi-square attack
In a natural photo, "pairs" of values such as 180/181 appear a different number of times. Hiding random bits makes each pair appear almost **equally** often. The chi-square test measures this, so the Analyze tab can detect LSB hiding **without the password**.

---

## API

All endpoints take a `multipart/form-data` body with an `image` file.

| Method | Endpoint | Extra fields | Response |
|--------|----------|--------------|----------|
| POST | `/api/capacity` | none | `{width, height, capacity_bytes, max_chars, max_chars_encrypted}` |
| POST | `/api/hide` | `message`, `password` (optional) | PNG file download |
| POST | `/api/reveal` | `password` (optional) | `{message, encrypted}` |
| POST | `/api/analyze` | none | `{verdict, signature, segments, suspicious_ratio, ...}` |
| GET | `/api/health` | none | `{status: "ok"}` |

Errors are JSON: `{"error": "Human readable message", "code": "machine_code"}`

| Code | HTTP | Meaning |
|------|------|---------|
| `unsupported_file` | 415 | Not a PNG/JPG/JPEG/BMP image |
| `file_too_large` | 413 | Larger than 10 MB |
| `empty_message` | 400 | Nothing to hide |
| `message_too_long` | 400 | The message does not fit in the image |
| `no_hidden_message` | 404 | No StegoLab payload in this image |
| `password_required` | 401 | The message is encrypted; send a password |
| `wrong_password` | 401 | Decryption failed (HMAC check) |

---

## Setup & run (Windows, PowerShell)

### Requirements
- **Python 3.10+**: check with `python --version`
- **Node.js 20+**: check with `node --version`

### Easiest way: one command

Open PowerShell in the `StegoLab` folder and run:

```powershell
.\start.ps1
```

Or just **double-click `start.bat`** in File Explorer.

The first run installs everything (takes a few minutes). After that it opens two server windows and the website at **http://localhost:5173**. To stop, close the two server windows.

> **Important:** the website is at **http://localhost:5173**.
> `http://127.0.0.1:5000` is only the backend API, not the website.

---

### Manual way (two terminals)

#### 1. Backend (Flask)

Open PowerShell in the `StegoLab` folder:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python app.py
```

The API now runs at **http://127.0.0.1:5000**. Keep this window open.

> If `Activate.ps1` is blocked, run this once:
> `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`

#### 2. Frontend (React)

Open a **second** PowerShell window in the `StegoLab` folder:

```powershell
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173** in your browser.

### Run the tests

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python -m pytest -v
```

### Optional: one server only (production-style)
Build the frontend; Flask then serves the website itself:

```powershell
cd frontend
npm run build
cd ..\backend
python app.py
```
Now everything runs at **http://127.0.0.1:5000**.

---

## Security notes & limitations
- LSB steganography is **not** robust: resizing, cropping, filters or JPG compression destroy the message.
- Without a password, anyone who knows the method can read the message. Use a password for real secrets.
- The chi-square detector is statistical: very short messages can go undetected, and very noisy images can give false alarms.
- The password strength meter is an estimate based on length and character types; dictionary words are weaker than it shows.

---

Built by **Zain Bhatti**
