# FireWatch AI (`Project Firewatch AI`)

> **AI-powered real-time fire and smoke detection platform for industrial and manufacturing safety (EHS).**

FireWatch AI monitors live camera feeds, detects **fire** and **smoke** using **YOLOv8**, plays an audible siren on confirmed events, saves tamper-evident alert snapshots with **SHA-256** checksums, guides operators through an emergency **SOP checklist**, and sends instant notifications (plus automatic escalation) via **Telegram** and **WhatsApp**.

It combines a fast **Rust (Laravel for Rust v0.4)** backend and queue worker, a **React 19 + Inertia.js v3 + TypeScript + Tailwind CSS v4** frontend, and a dedicated **Python FastAPI + Ultralytics YOLOv8** inference service.

---

## Table of Contents

- [How It Works](#how-it-works)
- [Key Features](#key-features)
- [Tech Stack](#tech-stack)
- [Prerequisites](#prerequisites)
- [Installation & Setup](#installation--setup)
- [Running the Application](#running-the-application)
- [Environment Variables](#environment-variables)
- [Roles, Permissions & User Approval](#roles-permissions--user-approval)
- [Notification Integrations (Telegram & WhatsApp)](#notification-integrations-telegram--whatsapp)
- [YOLO AI Microservice API](#yolo-ai-microservice-api)
- [Application Routes](#application-routes)
- [Project Structure](#project-structure)
- [Testing, Code Quality & CI](#testing-code-quality--ci)
- [Troubleshooting](#troubleshooting)
- [Security Notes](#security-notes)
- [License](#license)

---

## How It Works

```mermaid
flowchart LR
    Browser["Web UI (React 19 + Inertia v3)"] -->|HTTP / Session| RustApp["Rust Web Server\n(127.0.0.1:8000)"]
    RustApp -->|Multipart frame| YOLO["FastAPI + YOLOv8\n(127.0.0.1:8001)"]
    YOLO -->|Bounding boxes & confidence| RustApp
    RustApp -->|Alerts, cameras, roles, logs| DB[("MariaDB / MySQL\nproject_firewatch_ai")]
    RustApp -->|Dispatch jobs| Queue["Rust Queue Worker\n(queue:work)"]
    Queue -->|Alert + snapshot| Telegram["Telegram Bot API"]
    Queue -->|Alert + snapshot| WhatsApp["WhatsApp\n(Fonnte / WAHA / Webhook)"]
    RustApp -->|Snapshots & hashes| Storage["Local Storage\n(SHA-256 verified)"]
```

1. The browser captures frames from live cameras (or lets you upload a static test image) and sends them to the Rust server (`POST /fire-detections`).
2. The Rust server forwards the image to the local Python YOLOv8 service (`POST /detect`) and returns detected `fire` / `smoke` bounding boxes and confidence scores.
3. Operators can save alerts (`POST /fire-alerts`) with annotated snapshots stored on disk and fingerprinted with a **SHA-256** checksum.
4. Saving an alert dispatches background notification jobs to **Telegram** and **WhatsApp** via the database-backed queue worker.
5. If a `pending` alert stays unreviewed for more than **2 minutes**, it is automatically marked as escalated (`escalation_level = 1`) and re-notified to subscribed channels.

---

## Key Features

### Monitoring & Detection
- **Live Multi-Camera Monitor (`/live-monitor`)**: Monitor multiple camera feeds in real time with camera profiles, automatic reconnect handling, an audible fire-alarm siren (`/audio/fire-alarm-siren.mp3`), and kiosk-friendly viewing.
- **Static Image Tester**: Test fire/smoke detection on uploaded images without mixing test data into live camera feeds.
- **In-App YOLO Service Control**: Authorized users (`control_yolo_service`) can check the detector's health and start the local Python YOLO service right from the web interface (`POST /fire-detections/service`).

### Camera Profiles & ROI Zones
- **Camera Management (`/camera-profiles`)**: Store camera metadata including name, location, floor, person-in-charge (`pic_name`), nearest fire extinguisher (`nearest_apar`), device ID, optional stream URL, and per-camera `confidence_threshold`.
- **Region of Interest (ROI) Filtering**: Define `include` and `exclude` rectangular zones per camera to focus monitoring on critical areas and suppress false alarms from heat sources or normal production activity.

### Alerts, Evidence Integrity & Emergency SOP
- **Alert History & Time-Coded URLs (`/fire-alerts/{slug}`)**: Every alert gets a readable timestamp-based slug (e.g., `2026-12-19-14-30-05` in `Asia/Jakarta` timezone, with numeric suffixes for collisions).
- **Review Workflow**: Track alerts across four statuses: `pending`, `confirmed_fire`, `false_alarm`, and `resolved`, with reviewer attribution, timestamps, and resolution notes.
- **SHA-256 Evidence Integrity**: Every stored snapshot is hashed with a pure-Rust SHA-256 implementation (`src/actions/integrity.rs`) and checked on view, reporting `verified`, `tampered`, `missing`, or `unrecorded`.
- **Emergency SOP Checklist**: Each confirmed alert includes an interactive 4-step checklist recording who completed each step and when:
  1. Turn off the MCB / power source in the affected area (`power_off`)
  2. Evacuate occupants to a safe distance (`evacuate`)
  3. Use the nearest APAR / extinguisher if safe (`use_apar`)
  4. Contact the Fire Department (113) / building security (`call_firefighters`)
- **Append-Only Deletion Audit Logs (`/audit-logs`)**: Deleting one, selected, or all alerts records an immutable entry in `fire_alert_deletion_logs` containing who deleted it, when, why, the deletion scope, original metadata, and the recorded SHA-256 hash.

### Escalation & Multi-Channel Notifications
- **Automatic 2-Minute Escalation**: Pending alerts older than 2 minutes (`ESCALATION_DELAY_MINUTES = 2`) are escalated atomically so duplicate escalations are never sent. Escalation checks run via the scheduled task (`every_minute()` in `src/console/mod.rs`) and are also triggered automatically when the dashboard/monitor polls `GET /fire-detections/health`.
- **Telegram & WhatsApp Integrations**: Configure credentials directly from the web UI (`/integrations/telegram`, `/integrations/whatsapp`) or fall back to environment variables. Supports **Telegram Bot API** and **WhatsApp** via **Fonnte**, **WAHA**, or a custom **Webhook**, complete with built-in test-message buttons.

### Analytics, Security, i18n & PWA
- **Safety Analytics Dashboard (`/dashboard`)**: KPI metrics, fire vs. smoke comparisons, hourly false-alarm charts powered by **Chart.js**, and live service status indicators.
- **Role-Based Access Control (`/access-control`)**: Custom roles and **11 granular permissions** with 3 built-in roles seeded by default (`Administrator`, `Supervisor HSE`, `Operator Keamanan`).
- **Mandatory Admin Approval for New Accounts**: The **very first user** registered on an empty database automatically becomes an approved `Administrator`. All subsequent registrations start as `pending` until an administrator approves or rejects them (with an optional reason).
- **Profile & Active Session Management (`/profile`)**: Update profile info (name, department, job title, preferred language), change password, view login metadata (`last_login_at`, IP, user agent), and revoke individual or all other active device sessions.
- **Multilingual UI (i18n)**: Full translations for **Indonesian (`id`)**, **English (`en`)**, and **Japanese (`ja`)**, persisted per session and per user profile.
- **Installable PWA**: Includes `manifest.webmanifest`, service worker (`public/sw.js`), and app icons (`192x192`, `512x512`, maskable).
- **Public Pages**: Landing page (`/`) and project/architecture overview (`/about`).

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend & Queue** | Rust (Edition 2024, `rust-version = 1.99`), [Laravel for Rust](https://crates.io/crates/laravel-rust) `0.4`, Tokio, `mimalloc`, `serde`, `thiserror`, `tracing` |
| **AI Inference** | Python `3.10+`, FastAPI `>=0.115`, Uvicorn `>=0.30`, `python-multipart`, Ultralytics YOLOv8 (`fire_smoke_yolov8n.pt`), OpenCV (`opencv-python-headless`), NumPy `<2.0` |
| **Frontend** | React `19.3`, TypeScript `5.9`, Inertia.js `v3.11`, Tailwind CSS `v4.3`, Chart.js `4.6`, Phosphor Icons, i18next / react-i18next, Vite Plus (`vp`) |
| **Database** | MariaDB / MySQL (async driver via `laravel-rust`), database-backed sessions, cache, and queue |

---

## Prerequisites

Make sure the following are installed on your machine:

- **Rust** matching `rust-version = "1.99"` in `Cargo.toml` (plus `cargo`)
- **Node.js** `^22.18.0 || ^24.11.0 || >=26.0.0` and **npm**
- **Python** `3.10+` and `pip`
- **MariaDB** (recommended: `10.11+`, e.g., via XAMPP) or **MySQL** running on port `3306`

---

## Installation & Setup

### 1. Clone the repository

```bash
git clone <your-repo-url>
cd "Project Firewatch AI"
```

### 2. Configure environment variables

Copy `.env.example` to `.env`:

```bash
# Linux / macOS / Git Bash
cp .env.example .env

# Windows PowerShell
Copy-Item .env.example .env
```

Update `DATABASE_URL` in `.env` if your MariaDB/MySQL credentials differ from the default:

```env
DATABASE_URL=mariadb://root@127.0.0.1:3306/project_firewatch_ai
```

### 3. Create the database

Start MariaDB/MySQL (for example via XAMPP Control Panel), then create the database using phpMyAdmin or the MySQL CLI:

```sql
CREATE DATABASE IF NOT EXISTS `project_firewatch_ai`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
```

### 4. Install frontend dependencies

```bash
npm install
```

### 5. Install Python dependencies for the YOLO AI service

Using a virtual environment is recommended (the app automatically checks `.venv/` and `venv/` before falling back to system `python` / `py -3` / `python3`):

```bash
python -m venv .venv

# Windows PowerShell
.venv\Scripts\Activate.ps1

# Linux / macOS
source .venv/bin/activate

pip install -r detector/requirements.txt
```

> Make sure the model weight file `detector/models/fire_smoke_yolov8n.pt` is present. The detector will refuse to start if this file is missing.

### 6. Generate `APP_KEY`, run migrations, and build frontend assets

```bash
cargo run -- key:generate
cargo run -- migrate
npm run build
```

This runs all **24 forward-only migrations**, including seeding the 3 default roles (`Administrator`, `Supervisor HSE`, `Operator Keamanan`).

### 7. Create the first Administrator account

Start the app (see below) and open `http://127.0.0.1:8000/register`.

- The **first account** registered on an empty `users` table is automatically assigned the **Administrator** role and marked `approved`.
- Every account registered **after** that is assigned `Operator Keamanan` with status `pending` and must be approved by an admin in **Access Control** (`/access-control`) before it can log in.

---

## Running the Application

### Option A: Start all services together (Development Mode)

This uses `concurrently` and `nodemon` to run the Rust web server, queue worker, Vite dev server, and YOLO detector side by side with auto-reload:

```bash
npm run dev
```

### Option B: Run each service separately

Useful when debugging or running in production-like mode (without Vite HMR after `npm run build`):

```bash
# 1. YOLO AI Detector (port 8001)
python -m uvicorn detector.main:app --host 127.0.0.1 --port 8001

# 2. Web Server (port 8000)
cargo run

# 3. Queue Worker (required for Telegram/WhatsApp notifications)
cargo run -- queue:work

# 4. Frontend assets (choose one)
npm run build      # Production build served directly by Rust
npm run dev:vite   # Vite dev server with hot module reload
```

> **Tip:** If you start only the web server and queue worker, an authorized user can also click to start the local YOLO service directly from the **Live Monitor** UI (calls `POST /fire-detections/service`). Detector logs are written to `storage/logs/yolo-detector.log`.

### Accessing the app

- Web Application: `http://127.0.0.1:8000`
- Registration (first user = Admin): `http://127.0.0.1:8000/register`
- YOLO Health Check: `http://127.0.0.1:8001/health`
- YOLO Interactive API Docs (Swagger UI): `http://127.0.0.1:8001/docs`

---

## Environment Variables

All core settings are defined in `.env.example`:

| Variable | Default / Example | Description |
| :--- | :--- | :--- |
| `APP_NAME` | `"FireWatch AI"` | Application display name (also used in `MAIL_FROM_NAME`). |
| `APP_ENV` | `local` | Runtime environment (`local`, `testing`, `production`). |
| `APP_KEY` | *(generated)* | Encryption key generated by `cargo run -- key:generate`. |
| `APP_DEBUG` | `true` | Enables verbose error output when `true`. Set to `false` in production. |
| `APP_URL` | `http://localhost:8000` | Base URL used in links inside Telegram/WhatsApp alert messages. |
| `LOG_CHANNEL` / `LOG_LEVEL` | `stderr` / `info` | Logging destination and verbosity. |
| `DB_CONNECTION` | `mariadb` | Active database connection name. |
| `DATABASE_URL` | `mariadb://root@127.0.0.1:3306/project_firewatch_ai` | MariaDB/MySQL connection string. |
| `SESSION_DRIVER` | `database` | Stores active sessions in the `sessions` table (`SESSION_LIFETIME=120`). |
| `CACHE_STORE` | `database` | Stores cache entries in the `cache` table. |
| `QUEUE_CONNECTION` | `database` | Stores queued notification jobs in the `jobs` table. |
| `BCRYPT_ROUNDS` | `12` | Password hashing cost factor. |
| `FILESYSTEM_DISK` | `local` | Disk used for storing alert snapshots under `storage/app/private/`. |
| `YOLO_DETECTOR_URL` | `http://127.0.0.1:8001` | URL of the FastAPI YOLOv8 detector service. |
| `YOLO_PYTHON_BIN` | *(optional)* | Explicit Python binary path used when launching YOLO from the web UI (e.g., `C:\Program Files\Python312\python.exe`). |
| `TELEGRAM_BOT_TOKEN` | *(optional)* | Default Telegram Bot token if not configured in the web UI. |
| `TELEGRAM_CHAT_ID` | *(optional)* | Default Telegram chat or group ID. |
| `WHATSAPP_PROVIDER` | `fonnte` | WhatsApp gateway provider: `fonnte`, `waha`, or `webhook`. |
| `WHATSAPP_API_URL` | *(optional)* | Custom endpoint URL (defaults to `https://api.fonnte.com/send` for `fonnte`). |
| `WHATSAPP_API_TOKEN` | *(optional)* | API token / secret for your WhatsApp gateway. |
| `WHATSAPP_TARGET` | *(optional)* | Destination phone number or group ID. |
| `WHATSAPP_SESSION` | `default` | Session name used by `waha`. |
| `INERTIA_SSR` | `false` | Enables Inertia server-side rendering when `true`. |

Additional optional variables for Redis, Mail/Resend, Reverb WebSockets, and OpenTelemetry tracing are included in `.env.example`.

---

## Roles, Permissions & User Approval

Three roles are automatically created by the roles migration:

| Role | Slug | Default Access |
| :--- | :--- | :--- |
| **Administrator** *(system)* | `administrator` | All **11 permissions** (full system access). |
| **Supervisor HSE** | `supervisor-hse` | **10 permissions** (everything except `manage_users`). |
| **Operator Keamanan** | `operator-keamanan` | **5 permissions**: `view_dashboard`, `view_monitor`, `view_alerts`, `review_alerts`, `manage_sop`. |

You can create, edit, or delete custom roles in `/access-control` using any combination of these **11 permission keys**:

| Group | Permission Key | What It Allows |
| :--- | :--- | :--- |
| **Monitoring & Control** | `view_dashboard` | View incident KPIs, trend charts, and service status. |
| | `view_monitor` | Open Live Monitor and run fire/smoke detection. |
| | `control_yolo_service` | Start or inspect the local YOLO AI service (port `8001`). |
| **Alerts & Evidence** | `view_alerts` | View alert history, snapshots, and SHA-256 verification. |
| | `review_alerts` | Mark alerts as `confirmed_fire`, `false_alarm`, or `resolved`. |
| | `manage_sop` | Check off emergency SOP steps on confirmed alerts. |
| | `delete_alerts` | Delete one, selected, or all alerts (logged in audit trail). |
| **Infrastructure & Audit** | `manage_cameras` | Create, edit, toggle, and delete camera profiles & ROI zones. |
| | `view_deletion_logs` | Inspect the append-only deletion audit log. |
| **Integrations & Admin** | `manage_notifications` | Configure Telegram/WhatsApp bots and send test messages. |
| | `manage_users` | Manage users, approvals/rejections, roles, and permissions. |

---

## Notification Integrations (Telegram & WhatsApp)

Both channels can be configured **directly in the web UI** (saved in `notification_settings`, taking precedence over `.env` defaults) and require the **queue worker** (`cargo run -- queue:work`) to be running.

### Telegram (`/integrations/telegram`)
1. Create a bot with [@BotFather](https://t.me/BotFather) and copy the bot token.
2. Add the bot to your target group or start a chat with it, then obtain the `chat_id`.
3. Enable Telegram in **Integrations -> Telegram**, enter the Bot Token and Chat ID, choose whether to notify on 2-minute escalations, save, and click **Test**.

### WhatsApp (`/integrations/whatsapp`)
Choose one of three supported providers:
- **`fonnte`**: Uses `https://api.fonnte.com/send` by default. Requires `api_token` and `target`.
- **`waha`**: Self-hosted WhatsApp HTTP API. Requires `api_url`, `target`, and `session` (default: `default`); optional `api_token`.
- **`webhook`**: Custom JSON webhook endpoint. Requires `api_url`; optional `api_token`.

If a setting is left blank in the database, the app automatically falls back to the corresponding `TELEGRAM_*` or `WHATSAPP_*` environment variables.

---

## YOLO AI Microservice API

The Python inference service (`detector/main.py`) runs independently on port `8001` and exposes two endpoints:

### `GET /health`
Returns service readiness and loaded model metadata.

```json
{
  "status": "ok",
  "model": "fire_smoke_yolov8n.pt",
  "classes": ["smoke", "fire"]
}
```

### `POST /detect`
Runs YOLOv8 inference on a single uploaded image frame (`multipart/form-data`).

| Field | Type | Default | Notes |
| :--- | :--- | :--- | :--- |
| `frame` | file (required) | — | Image bytes decoded via OpenCV (`400` if empty or invalid). |
| `confidence` | float (optional) | `0.45` | Automatically clamped to `0.1`–`0.95`. |

**Example response:**

```json
{
  "width": 1280,
  "height": 720,
  "detections": [
    {
      "label": "fire",
      "confidence": 87.42,
      "bbox": {
        "x": 412.5,
        "y": 210.3,
        "width": 154.0,
        "height": 198.2
      }
    }
  ]
}
```

> Results are sorted from highest to lowest confidence. The Rust backend exposes this safely to authenticated users at `POST /fire-detections` (max **5 MB** image upload).

---

## Application Routes

### Public Routes
- `GET /` — Landing page
- `GET /about` — Project overview and technical architecture
- `POST /locale` — Switch active UI language (`id`, `en`, `ja`)
- `GET /api/version` — Returns the active `laravel-rust` framework version

### Guest / Auth Routes
- `GET / POST /login` — Sign in
- `GET / POST /register` — Create an account (first user = approved Admin; subsequent = pending approval)
- `GET / POST /forgot-password` — Request password reset link
- `GET /reset-password/{token}`, `POST /reset-password` — Reset password

### Authenticated Routes
- `GET /dashboard` — Analytics dashboard
- `GET /live-monitor` — Multi-camera live monitor & static image tester
- `GET /camera-profiles` — Camera profile list & ROI configuration
- `POST /cameras`, `POST|PATCH /cameras/{camera}`, `DELETE /cameras/{camera}` — Camera CRUD
- `GET /fire-detections/health` — YOLO health status & overdue escalation check
- `POST /fire-detections` — Proxy frame detection to YOLO (max 5 MB)
- `POST /fire-detections/service` — Start the local YOLO service
- `GET /fire-alerts` — Alert history
- `POST /fire-alerts` — Save a new fire/smoke alert with snapshot (max 32 MB upload limit)
- `POST /fire-alerts/deletions` — Bulk alert deletion with audit log
- `GET /fire-alerts/{fire_alert}` — Alert detail page (looked up by `slug`)
- `DELETE /fire-alerts/{fire_alert}` — Delete a single alert (logged)
- `POST /fire-alerts/{fire_alert}/review` — Update status & resolution notes
- `POST /fire-alerts/{fire_alert}/sop` — Toggle emergency SOP checklist steps
- `GET /fire-alerts/{fire_alert}/snapshot` — Serve stored snapshot image
- `GET /audit-logs` — Append-only deletion audit logs
- `GET /integrations/telegram`, `POST /settings/telegram`, `POST /settings/telegram/test`
- `GET /integrations/whatsapp`, `POST /settings/whatsapp`, `POST /settings/whatsapp/test`
- `GET /access-control` — Users, approvals, and roles management
- `POST /users`, `POST|PATCH /users/{user}`, `DELETE /users/{user}` — User management
- `POST|PATCH /users/{user}/approval` — Approve or reject pending accounts
- `POST /roles`, `POST|PATCH /roles/{role}`, `DELETE /roles/{role}` — Role management
- `GET /profile`, `POST|PATCH /profile`, `POST|PUT /profile/password` — Account profile & password
- `DELETE /profile/sessions`, `DELETE /profile/sessions/{session_id}` — Revoke active sessions
- `POST /logout` — Sign out

---

## Project Structure

```text
.
├── .github/workflows/ci.yml   # GitHub Actions CI (Rust + MariaDB 11 & Frontend checks)
├── database/
│   ├── migrations/            # 24 forward-only schema & role migrations
│   └── seeders/               # Database seeders
├── detector/
│   ├── main.py                # FastAPI + YOLOv8 inference service (port 8001)
│   ├── requirements.txt       # Python dependencies
│   └── models/                # YOLOv8 weights (fire_smoke_yolov8n.pt)
├── public/
│   ├── audio/                 # fire-alarm-siren.mp3
│   ├── icons/                 # Logo & PWA icons (192, 512, maskable)
│   ├── images/                # Public & auth carousel images
│   ├── manifest.webmanifest   # PWA manifest
│   └── sw.js                  # Service worker
├── resources/
│   ├── css/                   # Tailwind CSS v4 styles
│   ├── js/
│   │   ├── components/        # Reusable UI components (charts, ROI/cards, SOP, etc.)
│   │   ├── layouts/           # AppLayout & GuestLayout
│   │   ├── locales/           # i18n translations (en.ts, id.ts, ja.ts)
│   │   └── pages/             # 17 Inertia React pages
│   └── views/                 # Root HTML template
├── src/
│   ├── actions/               # Domain logic (fire alerts, SHA-256 integrity, Telegram, WhatsApp)
│   ├── config/                # Database, CORS, and service configuration
│   ├── console/               # Scheduled 1-minute SLA escalation task
│   ├── http/
│   │   ├── handlers/          # Resource-oriented HTTP handlers (25 modules)
│   │   └── middleware/        # Inertia shared props middleware
│   ├── jobs/                  # Background jobs (escalation, Telegram, WhatsApp)
│   ├── models/                # Models, enums, policies, and factories (6 domain models)
│   ├── routes/                # web.rs, api.rs, channels.rs
│   ├── support/               # Shared helpers
│   └── testing.rs             # Test bootstrap with refresh_database()
└── tests/                     # Feature tests (about, api, auth, fire_alerts, locale, profile, users, welcome)
```

---

## Testing, Code Quality & CI

### Rust checks

```bash
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test
```

> **Note about parallel test databases:** `src/testing.rs` enables `.refresh_database()`, so when `cargo test` runs against MariaDB/MySQL, Laravel for Rust automatically creates isolated numbered slot databases (e.g., `project_firewatch_ai_1`, `project_firewatch_ai_2`, etc.) so concurrent tests never collide with each other or modify your main database. These slots are reused across test runs and can be safely dropped if you ever want to clean them up — they will be recreated on the next `cargo test`.

### Frontend checks

```bash
npm run types:check   # TypeScript type checking (tsc --noEmit)
npm run check         # Lint & format checks (vp check)
npm run check:fix     # Auto-fix lint/formatting issues
npm run build         # Production asset build
```

### Continuous Integration

GitHub Actions (`.github/workflows/ci.yml`) runs two jobs on every push to `main`/`master` and on every pull request:
- **Rust**: Spins up `mariadb:11`, runs `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings`, and `cargo test`.
- **Frontend**: Uses Node.js 24, runs `npm ci`, `npm run types:check`, `npm run check`, and `npm run build`.

---

## Troubleshooting

- **Database connection error on startup**
  Make sure MariaDB/MySQL is running on `127.0.0.1:3306`, verify `DATABASE_URL` in `.env`, and confirm the database `project_firewatch_ai` exists before running `cargo run -- migrate`.
- **YOLO detector shows offline / fails to start from the UI**
  Verify all packages in `detector/requirements.txt` are installed in the active `.venv` or Python interpreter. If you have multiple Python installations on your machine, set `YOLO_PYTHON_BIN` in `.env` to the exact executable path (and inspect `storage/logs/yolo-detector.log`).
- **Telegram or WhatsApp notifications are not being sent**
  Confirm the queue worker (`cargo run -- queue:work`) is running, double-check that the integration toggle is **enabled** in the web UI, and test connectivity using the built-in **Test** button.
- **Port `8000` or `8001` is already in use**
  Stop the existing process occupying that port (or change `YOLO_DETECTOR_URL` if running the detector on another port/host).
- **New user cannot log in after registering**
  This is expected for any account created after the first user. Log in as the Administrator and approve the account under **Access Control** (`/access-control`).

---

## Security Notes

- **Never commit secrets or generated artifacts** — keep `.env`, `target/`, `node_modules/`, `public/build/`, and `storage/app/private/` out of Git (covered by `.gitignore` and `storage/app/.gitignore`).
- **Set `APP_DEBUG=false`** and use a strong database password before deploying to a production environment.
- **Limit network exposure** — keep MariaDB (`3306`) and the YOLO detector (`8001`) bound to `127.0.0.1` or an internal private network rather than exposing them directly to the public internet.
- **Rotate bot tokens & API keys** immediately if they are ever exposed in logs or screenshots.

---

## License

This project is open-source software licensed under the [MIT License](LICENSE.md). Copyright (c) 2026 Ferdy Setia.
