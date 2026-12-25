# StudyMate Website & Embeddable Chatbot Widget

This folder contains the React + Vite website for **StudyMate RAG** and its standalone, embeddable JavaScript chatbot widget (`dist/widget.js`).

The widget connects to your FastAPI backend's read-only `POST /widget/ask` endpoint without changing the existing `/ask` endpoint, RAG pipeline, database schema, Supabase authentication, or Streamlit frontend.

---

## Project Structure

```text
website/
├── index.html                  # Main website HTML entry
├── package.json                # Scripts and dependencies
├── test-widget.html            # Plain HTML CSS-isolation & live widget test page
├── vite.config.js              # Website dev/build config
├── vite.widget.config.js       # Standalone IIFE widget build config
├── public/
│   └── favicon.svg
├── dist/                       # Build output (generated)
│   ├── index.html
│   ├── assets/
│   └── widget.js               # Single-file embeddable widget bundle
└── src/
    ├── App.jsx
    ├── index.css
    ├── main.jsx
    ├── components/
    │   ├── ChatWidget.jsx      # Floating chatbot UI (Live & Demo modes)
    │   ├── FeatureCard.jsx
    │   └── Navbar.jsx
    ├── pages/
    │   └── HomePage.jsx        # StudyMate homepage (renders ChatWidget in Demo mode)
    ├── services/
    │   └── widgetApi.js        # fetch() + AbortController wrapper for POST /widget/ask
    └── widget/
        ├── entry.js            # Shadow DOM mount, script attribute reader, global API
        └── widget.css          # Tailwind v4 + :host style reset
```

---

## Local Setup

Requirements:
- Node.js LTS (v18+ recommended) and npm
- Python virtual environment inside the parent `StudyMate/` folder (for running the FastAPI backend)

Install frontend dependencies:

```powershell
cd C:\Users\Krush\OneDrive\Documents\StudyMate_Web_Implement\StudyMate\website
npm install
```

*(If Windows PowerShell blocks `npm.ps1`, use `npm.cmd` instead of `npm`.)*

---

## Required Commands

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Start the React website locally at `http://localhost:5173` |
| `npm run build` | Build the main React website into `dist/` |
| `npm run build:widget` | Build the standalone embeddable bundle at `dist/widget.js` |
| `npm run preview` | Preview the built website locally |

---

## How to Run the Website (Demo Mode)

```powershell
cd C:\Users\Krush\OneDrive\Documents\StudyMate_Web_Implement\StudyMate\website
npm run dev
```

Open `http://localhost:5173`. Because `HomePage.jsx` renders `<ChatWidget />` without `apiUrl` or `widgetKey`, the widget safely runs in **Demo Mode** and never pretends demo replies are real AI answers.

---

## How to Build the Standalone Widget

```powershell
cd C:\Users\Krush\OneDrive\Documents\StudyMate_Web_Implement\StudyMate\website
npm run build:widget
```

This creates a single self-contained file: `dist/widget.js`.

Host websites do **not** need React, React DOM, or Tailwind CSS. All runtime code and styles are bundled inside `widget.js` and isolated using Shadow DOM.

*(If you run both builds, run `npm run build` first and `npm run build:widget` second so `dist/widget.js` stays present alongside `dist/index.html`.)*

---

## Local Backend Requirements (Live Testing)

Open a **separate PowerShell terminal** for FastAPI. You do **not** need to edit `.env` for local testing — use temporary session variables:

```powershell
cd C:\Users\Krush\OneDrive\Documents\StudyMate_Web_Implement\StudyMate

# Allow the local test page origin for CORS (read once at startup)
$env:CORS_ORIGINS = "http://localhost:4173"

# Configure a local public widget key mapped to a Supabase user who already has PDFs uploaded
$env:WIDGET_CLIENTS_JSON = '{"pub_local_test_key":{"owner_user_id":"YOUR-SUPABASE-USER-UUID","allowed_origins":["http://localhost:4173"],"enabled":true}}'

# Start FastAPI
.\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000 --reload
```

Notes:
- `CORS_ORIGINS` is read **once at startup**. Restart `uvicorn` whenever you change it.
- `WIDGET_CLIENTS_JSON` is read **on every `POST /widget/ask` request**.
- Never commit real user UUIDs or secrets to Git.

---

## How to Run `test-widget.html`

Serve the `website/` folder over HTTP on port `4173`:

```powershell
python -m http.server 4173 --directory C:\Users\Krush\OneDrive\Documents\StudyMate_Web_Implement\StudyMate\website
```

Then open:

```text
http://localhost:4173/test-widget.html
```

Do **not** open `test-widget.html` by double-clicking it (`file://`). Browsers send `Origin: null` for `file://` URLs, which `POST /widget/ask` correctly rejects with `403`.

What to check:
- The host page's red button, dashed orange input, and serif fonts do **not** leak into the white-and-purple widget.
- The widget header shows the green **Live** badge.
- Sending a question displays `"Searching your documents..."` with animated dots while waiting.
- The AI answer renders safely as text with a **Sources** list (`filename` and page badge `p. X`).
- Closing and reopening keeps earlier messages visible; the trash icon clears the chat.
- `Enter` sends, `Shift + Enter` inserts a new line, and `Escape` closes the chat.

---

## Widget Configuration

### Script Tag (Recommended)

```html
<script
  src="./dist/widget.js"
  data-api-url="http://127.0.0.1:8000"
  data-widget-key="pub_local_test_key"
></script>
```

| Attribute | Required for Live Mode | Description |
| :--- | :---: | :--- |
| `data-api-url` | Yes | Base URL of the FastAPI backend (no trailing slash needed) |
| `data-widget-key` | Yes | Public widget identifier configured in `WIDGET_CLIENTS_JSON` |

If either attribute is missing, the widget falls back to **Demo Mode**.

### Programmatic JavaScript API

```js
window.StudyMateWidget.unmount();

window.StudyMateWidget.mount({
  apiUrl: 'http://127.0.0.1:8000',
  widgetKey: 'pub_local_test_key',
});
```

---

## Production Embedding Instructions

After hosting `dist/widget.js` and configuring the client's domain on your backend:

```html
<script
  src="https://YOUR-WIDGET-HOST/widget.js"
  data-api-url="https://YOUR-BACKEND-URL"
  data-widget-key="YOUR-PUBLIC-WIDGET-KEY"
></script>
```

On the backend (for example, in your Render environment variables):
1. Add the customer's exact HTTPS origin (e.g., `https://YOUR-CUSTOMER-DOMAIN`) to `CORS_ORIGINS` (comma-separated, no trailing slash, never `*` with credentials enabled).
2. Add the customer's entry to `WIDGET_CLIENTS_JSON` with `"enabled": true`, `"owner_user_id"`, and `"allowed_origins": ["https://YOUR-CUSTOMER-DOMAIN"]`.
3. Restart the backend so `CORS_ORIGINS` takes effect.

---

## Security Precautions

- **Never** put Supabase service-role keys, Gemini API keys, OpenRouter API keys, or user UUIDs in frontend HTML or JavaScript.
- Treat `data-widget-key` strictly as a **public identifier**, not a secret password.
- Always use `https://` in production for both the widget host and backend API.
- Keep `allowed_origins` and `CORS_ORIGINS` restricted to exact domains (no wildcards).
- AI responses are rendered strictly as plain text (never `dangerouslySetInnerHTML`) to prevent XSS.
- Keep backend rate limiting (`5/minute` per IP on `/widget/ask`) and input/output security filters enabled.
- Remember: `Origin` checks protect browser embedding, but do not stop non-browser scripts — monitor usage quotas on your LLM/embedding providers.

---

## Common Errors and Solutions

| Symptom | Likely Cause | Fix |
| :--- | :--- | :--- |
| **`Widget access denied` (403)** | Missing/invalid/disabled `X-Widget-Key`, wrong `Origin`, or opened via `file://` | Serve over `http://localhost:4173`, check `WIDGET_CLIENTS_JSON` key, `"enabled": true`, and exact `allowed_origins` match. |
| **CORS error in browser console** | `CORS_ORIGINS` missing the page origin or backend not restarted | Set `$env:CORS_ORIGINS = "http://localhost:4173"` and restart `uvicorn`. |
| **`No documents are available` (404)** | Resolved `owner_user_id` has no uploaded PDFs in Supabase | Upload PDFs for that user through StudyMate first. |
| **`Too many requests` (429)** | Exceeded `5/minute` per-IP limit | Wait one minute and try again. |
| **`Unable to connect to StudyMate`** | FastAPI server not running or wrong `data-api-url` | Start `uvicorn` on `127.0.0.1:8000` and verify `http://127.0.0.1:8000/health`. |
| **`Request took too long`** | Cold start on free hosting or slow LLM response (>60s) | Wait for the backend to wake up and retry. |
| **Characters like `coreâ€™s` in PowerShell** | Terminal decoded UTF-8 JSON bytes using Windows-1252 | FastAPI returns UTF-8 bytes; `widgetApi.js` explicitly decodes responses with `TextDecoder('utf-8')`, so browsers display `core’s` properly. |
| **`npm.ps1 cannot be loaded`** | Windows PowerShell execution policy | Use `npm.cmd` instead of `npm` (e.g., `npm.cmd run build:widget`). |
| **Widget still shows old version** | Forgot to rebuild `dist/widget.js` or browser cached it | Run `npm run build:widget` and hard-refresh the browser (`Ctrl + Shift + R`). |
