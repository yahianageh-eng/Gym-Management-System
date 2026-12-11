# Gym Management System (MIS) — Pre-Implementation Audit & Master Plan

> [!IMPORTANT]
> **Status:** Pre-implementation review only. No code, database files, or project directories have been created yet. Implementation will begin only after your approval.

---

## 1. Current Project Structure & Environment Inspection

An inspection of the workspace and local environment found the following:

- **Active Workspace:** None currently set.
- **Default Project Directory (`/Users/ta/.gemini/antigravity/scratch`):** Empty (no existing source code or UI files yet).
- **Existing Project Documentation (Conversation Artifacts):**
  - [gym_mis_requirements_analysis.md](file:///Users/ta/.gemini/antigravity/brain/79f29431-f526-409c-8a86-bc2e871cf8c2/gym_mis_requirements_analysis.md) — Approved 12-section Systems Analysis & Requirements Specification.
  - [gym_mis_database_design.md](file:///Users/ta/.gemini/antigravity/brain/79f29431-f526-409c-8a86-bc2e871cf8c2/gym_mis_database_design.md) — Approved 7-table 3NF Relational Database Design, DDL, and sample data.
  - [gym_mis_ui_ux_design.md](file:///Users/ta/.gemini/antigravity/brain/79f29431-f526-409c-8a86-bc2e871cf8c2/gym_mis_ui_ux_design.md) — Approved UI/UX Design Blueprint (tokens, layout, 11 reusable components, user flows).
- **Installed Local Tooling Verified:**
  - `Node.js v24.14.0` + `npm`
  - `Python 3.14.2`
  - `SQLite 3.54.0` (built-in CLI + Node v24 native `node:sqlite`)
  - `mysql` CLI (`/opt/homebrew/bin/mysql`)

> [!WARNING]
> **If you already have an existing codebase in another folder on your Mac**, please open that folder as the active workspace (or share its path) before approving this plan so I can inspect and preserve your existing code. Otherwise, I will create the project cleanly at `/Users/ta/.gemini/antigravity/scratch/gym-mis`.

---

## 2. Existing Features vs. Missing Features (Gap Analysis)

| Area | Current State | Missing / To Be Implemented |
| :--- | :--- | :--- |
| **Requirements & Business Rules** | Complete (Modules 1–7 documented) | Formalize **Module 8: Settings** (gym profile, currency, expiry-warning threshold, staff user management, password change). |
| **Database Schema** | Designed for 7 tables (`users`, `members`, `membership_plans`, `subscriptions`, `payments`, `trainers`, `trainer_assignments`) | Add `gym_settings` table for Module 8; execute real DB schema + seed script. |
| **Backend API & Auth** | Not implemented | Full REST API, session/JWT auth, password hashing, RBAC (`Admin` vs. `Staff`), centralized validation, and business rule enforcement. |
| **Frontend UI (Modules 1–8)** | Design blueprint complete | Implement exact design system, `AppShell`, 11 reusable components, and all 8 connected pages backed by live API calls (zero hardcoded UI data). |
| **Verification & Tests** | Not implemented | Automated API/DB integrity checks + end-to-end UI workflow verification. |

---

## 3. Proposed Implementation Architecture

To keep the project **clean, maintainable, lightweight, and free of overengineering**, I propose a focused **Monorepo (Express REST API + React/Vite SPA + SQLite Real Relational DB)**:

### 3.1 Technology Stack (Minimal Dependencies)
- **Database:** **SQLite 3** (using Node v24's built-in `node:sqlite` — zero native-compile headaches, zero daemon setup, full ACID transactions, `PRAGMA foreign_keys = ON`, `CHECK` constraints, and real SQL queries). We will also keep the MySQL-compatible schema reference in `database/schema.mysql.sql`.
- **Backend (`server/`):** **Node.js (v24) + Express** with a clean 3-layer architecture (`routes → controllers/services → db`). Dependencies kept minimal: `express`, `bcryptjs`, `jsonwebtoken` (or `express-session`), `cors`, `zod` (request validation).
- **Frontend (`client/`):** **React + Vite + Tailwind CSS** + `lucide-react` (icons) + `recharts` (simple bar/donut charts for Dashboard & Reports) + `react-router-dom`. Preserves 100% of the visual style, colors, typography, and component structure from [gym_mis_ui_ux_design.md](file:///Users/ta/.gemini/antigravity/brain/79f29431-f526-409c-8a86-bc2e871cf8c2/gym_mis_ui_ux_design.md).

### 3.2 Proposed Project Structure
```text
/Users/ta/.gemini/antigravity/scratch/gym-mis/
├── database/
│   ├── schema.sqlite.sql         # Active SQLite DDL (all 8 tables + indexes)
│   ├── seed.sqlite.sql           # Initial realistic seed data + default Admin/Staff users
│   └── schema.mysql.sql          # MySQL 8.0+ reference DDL
├── server/
│   ├── package.json
│   └── src/
│       ├── index.js              # Express entry point
│       ├── db/
│       │   ├── connection.js     # SQLite connection + PRAGMA foreign_keys = ON + auto-init
│       │   └── expirySync.js     # Marks overdue Active subscriptions as Expired on read
│       ├── middleware/
│       │   ├── auth.js           # Verify token/session + attach req.user
│       │   ├── rbac.js           # requireRole('Admin') guard
│       │   └── errorHandler.js   # Uniform JSON error & SQLite constraint mapping
│       ├── routes/               # auth, dashboard, members, plans, subscriptions, payments, trainers, reports, settings
│       └── services/             # Business rules (BR-01..BR-07), transactions, report SQL
└── client/
    ├── package.json
    ├── index.html
    └── src/
        ├── api/client.js         # Centralized fetch wrapper with auth header & error handling
        ├── context/AuthContext.jsx
        ├── components/           # All 11 reusable components (AppShell, DataTable, FormModal, etc.)
        └── pages/                # Login + all 8 modules (Dashboard, Members, Plans, Subscriptions, Payments, Trainers, Reports, Settings)
```

### 3.3 Inter-Module Communication
- **Frontend → Backend:** Every module communicates exclusively through versioned REST endpoints (`/api/auth`, `/api/dashboard`, `/api/members`, `/api/plans`, `/api/subscriptions`, `/api/payments`, `/api/trainers`, `/api/reports`, `/api/settings`).
- **Cross-Module Transactional Flows:**
  - *Onboarding / Renewal:* `POST /api/subscriptions` optionally accepts an inline `payment` object and executes both `INSERT INTO subscriptions` and `INSERT INTO payments` inside a single **SQLite transaction** so partial failures never leave orphaned records.
  - *Trainer Reassignment:* `POST /api/trainers/assignments` atomically ends any existing `Active` assignment for that member before inserting the new one.
  - *Settings Propagation:* `GET /api/settings` provides `gym_name`, `currency_symbol`, and `expiry_warning_days` (default `7`) used dynamically by Dashboard alerts, Receipts, and Reports.

---

## 4. Database Requirements

All **7 approved tables** from [gym_mis_database_design.md](file:///Users/ta/.gemini/antigravity/brain/79f29431-f526-409c-8a86-bc2e871cf8c2/gym_mis_database_design.md) will be implemented with full PK/FK constraints, `CHECK` constraints, `UNIQUE` indexes, and `ON DELETE RESTRICT`:

1. `users`
2. `members`
3. `membership_plans`
4. `subscriptions`
5. `payments`
6. `trainers`
7. `trainer_assignments`
8. **`gym_settings` (New — for Module 8: Settings):**
   - `setting_id` (`INTEGER PRIMARY KEY CHECK (setting_id = 1)` — enforces single configuration row)
   - `gym_name` (`TEXT NOT NULL DEFAULT 'IronCore Fitness'`)
   - `gym_phone` (`TEXT`)
   - `gym_address` (`TEXT`)
   - `currency_symbol` (`TEXT NOT NULL DEFAULT '$'`)
   - `expiry_warning_days` (`INTEGER NOT NULL DEFAULT 7 CHECK (expiry_warning_days >= 1)`)
   - `updated_at` (`TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP`)

---

## 5. Module Dependencies

```mermaid
flowchart TD
    DB["Real SQLite Database (8 Tables)"] --> AUTH["Auth & RBAC (users)"]
    DB --> SET["8. Settings (gym_settings + staff users)"]
    AUTH --> MEM["2. Members Management"]
    AUTH --> PLN["3. Membership Plans"]
    AUTH --> TRN["6. Trainers Management"]
    MEM --> SUB["4. Subscriptions Management"]
    PLN --> SUB
    SUB --> PAY["5. Payments Management"]
    MEM --> TRN
    SUB --> DASH["1. Dashboard"]
    PAY --> DASH
    SET --> DASH
    SUB --> REP["7. Reports & Analytics"]
    PAY --> REP
    TRN --> REP
```

---

## 6. Step-by-Step Implementation Plan

Each phase is self-contained and verified before moving to the next:

1. **Phase 1 — Project Scaffold & Database Layer:**
   - Initialize `server/`, `client/`, and `database/` inside `/Users/ta/.gemini/antigravity/scratch/gym-mis`.
   - Implement `schema.sqlite.sql`, `seed.sqlite.sql`, and `connection.js` with `PRAGMA foreign_keys = ON`.
   - Verify all 8 tables, foreign keys, `CHECK` constraints, and seed records via SQLite CLI.
2. **Phase 2 — Backend Auth, Middleware & Settings API:**
   - Implement login (`POST /api/auth/login`), current user (`GET /api/auth/me`), change password, RBAC middleware, and Module 8 (`GET/PUT /api/settings`, Admin CRUD for `/api/users`).
   - Verify Admin vs. Staff permission boundaries.
3. **Phase 3 — Backend Core CRUD, Business Rules & Reporting APIs:**
   - Implement Members (with 360-degree profile endpoint), Plans, Subscriptions (auto-calculated `end_date`, `price_snapshot`, BR-01 enforcement, expiry sync, transactional renew + payment), Payments (receipt endpoint, Admin refund/void), Trainers & Assignments (BR-06 atomic reassignment), Dashboard KPIs + chart series, and Reports (Revenue, Expiring/Expired, Trainer Workload + CSV export).
   - Run automated API test script verifying all CRUD operations and business rules against the real database.
4. **Phase 4 — Frontend Design System, AppShell & Reusable Components:**
   - Configure Tailwind with the exact color tokens, `Inter` typography, `tabular-nums`, and 8px spacing from `gym_mis_ui_ux_design.md`.
   - Build all 11 reusable components (`AppShell`, `PageHeader`, `StatCard`, `FilterToolbar`, `DataTable`, `StatusBadge`, `FormModal`, `DetailDrawer`, `ConfirmDialog`, `EmptyState`, `ToastNotification`) plus the Login page.
5. **Phase 5 — Frontend Operational Modules (Modules 2–6):**
   - Build Members Management (with Member Detail Drawer + 3 tabs), Membership Plans, Subscriptions Management (live auto-calculated End Date & Renewal flow), Payments Management (Record Payment + Printable Receipt Modal + Refund/Void), and Trainers Management (Client Drawer + Assign/Reassign flow).
6. **Phase 6 — Frontend Dashboard, Reports & Settings (Modules 1, 7, 8):**
   - Build Dashboard (4 KPI cards, 2 Recharts graphs, Expiring Soon quick-renew table).
   - Build Reports & Analytics (3 Admin tabs, date range filter, charts, Print/CSV export).
   - Build Settings (Gym Profile form, Staff Users CRUD table for Admin, Change Password form for all users).
7. **Phase 7 — Full-Stack Integration & End-to-End Verification:**
   - Start both servers, verify zero console/network errors, test full user flows (login as Admin and Staff, onboard member → subscribe → pay → print receipt → assign trainer → verify dashboard KPIs & reports update live from SQLite → update settings).

---

## 7. Potential Technical Problems & Mitigations

| Potential Problem | Impact | Mitigation |
| :--- | :--- | :--- |
| **SQLite Foreign Keys Disabled by Default** | `ON DELETE RESTRICT` and FK checks silently ignored. | Execute `PRAGMA foreign_keys = ON;` immediately on DB connection initialization and verify in startup check. |
| **Stale `Active` Subscriptions After `end_date` Passes** | Dashboard/reports show expired members as `Active` without a background cron job. | Run a lightweight, indexed `UPDATE subscriptions SET status = 'Expired' WHERE status = 'Active' AND end_date < date('now')` helper (`expirySync.js`) automatically on dashboard/subscription/report reads. |
| **SQLite vs. MySQL Syntax Differences (`ENUM`, `UNSIGNED`)** | Raw MySQL DDL fails in SQLite. | Translate `ENUM` cleanly to `TEXT CHECK (col IN (...))` in `schema.sqlite.sql` while keeping `schema.mysql.sql` 100% synced for academic submission. |
| **Duplicate Active Subscription / Trainer (BR-01, BR-06)** | Race conditions or buggy UI could create two `Active` rows for one member. | Enforce with SQLite **partial unique indexes** (`CREATE UNIQUE INDEX uq_one_active_sub ON subscriptions(member_id) WHERE status = 'Active';`) AND clear service-layer validation errors. |
| **Floating-Point Rounding on Currency** | JavaScript math producing `$120.00000001`. | Round monetary calculations cleanly to 2 decimal places (`Math.round(val * 100) / 100`) and format consistently with `Intl.NumberFormat` + `currency_symbol` from Settings. |
| **No Active Workspace / Existing Files** | Risk of building in the wrong folder if you already have local code. | Waiting for your confirmation before creating `/Users/ta/.gemini/antigravity/scratch/gym-mis`. |
