# Gym Management System (MIS)

A complete, modular **Gym Management Information System (MIS)** designed for gym staff to manage members, membership plans, subscriptions, payments, trainers, management reports, and gym settings with full relational data integrity and role-based access control.

---

## Features (8 Integrated Modules)

1. **Dashboard** — Live KPIs, 6-month revenue chart, plan distribution donut chart, expiring-soon alerts with quick renewal, recent payments, and recent members.
2. **Members Management** — Full CRUD, search & status filters, duplicate phone/email protection, soft-deactivation, and 360-degree member profile drawer (subscriptions, payments, trainer history).
3. **Membership Plans** — Plan catalog with duration, pricing, subscriber counts, Admin-only editing/archival, and BR-03 historical price preservation.
4. **Subscriptions Management** — Auto-calculated end dates, price snapshots, single active subscription enforcement (BR-01), expiry warnings, atomic renewals + optional inline payment, cancellation, and Admin end-date adjustment.
5. **Payments Management** — Full & partial payment support, remaining-balance & overpayment enforcement, printable payment receipts, and Admin-only Refund/Void audit trail (no hard deletes).
6. **Trainers & Assignments** — Trainer directory (Admin-only CRUD, active-client deactivation guard) and member-to-trainer assignments with atomic reassignment and history (BR-05, BR-06).
7. **Reports & Analytics (Admin Only)** — Date-range filtered Revenue Report, Subscriptions & Plan Distribution Report, and Trainer Workload Report with Recharts visualizations, Print, and CSV export.
8. **Settings** — Gym Profile (Admin write / Staff read-only), Staff Accounts Management (Admin only), and Change Password (all authenticated users).

---

## Technology Stack

- **Backend:** Node.js v24 (`node:sqlite`), Express.js, `bcryptjs`, `jsonwebtoken`, `zod`
- **Database:** SQLite 3 (active runtime DB with `PRAGMA foreign_keys = ON`, WAL mode, `CHECK` constraints, and partial unique indexes) + synced MySQL 8.0+ reference DDL (`database/schema.mysql.sql`)
- **Frontend:** React 19, Vite, Tailwind CSS v4, React Router v7, Lucide Icons, Recharts

---

## Prerequisites

- **Node.js v24+** (`node -v`) — required for built-in `node:sqlite`
- **npm** (`npm -v`)
- Optional: `sqlite3` CLI for direct database inspection

---

## Installation & Setup

### 1. Install Dependencies
```bash
npm run install:all
```

### 2. Configure Environment Variables
Copy `server/.env.example` to `server/.env` and generate a strong `JWT_SECRET` (minimum 32 characters):

```bash
cp server/.env.example server/.env
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```
Paste the generated hex string into `JWT_SECRET=` inside `server/.env`.

> **Security Note:** `.env` and `database/*.sqlite` are excluded from Git via `.gitignore`. Never commit secrets or production databases to version control.

### 3. Initialize & Seed the Database
```bash
# Initialize schema and load realistic development/testing seed data
npm run db:seed

# (Optional) Wipe and cleanly re-seed the database
npm run db:reset
```

---

## Running the Application

Start the backend API and frontend dev server in two terminals:

```bash
# Terminal 1 — Backend API (http://localhost:4000)
npm run dev:server

# Terminal 2 — Frontend Vite App (http://localhost:5173)
npm run dev:client
```

Open **http://localhost:5173** in your browser.

---

## Development-Only Demo Accounts

> **Warning:** These accounts are seeded by `npm run db:seed` for local development and testing only. Change or remove them before any production deployment.

| Role | Username | Password | Permissions |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin_sarah` | `Admin123!` | Full access to all 8 modules, plans, trainers, refunds/voids, reports, settings, and staff accounts |
| **Staff** | `staff_omar` | `Staff123!` | Operational access (Dashboard, Members, read-only Plans, Subscriptions, Payments without refunds, Trainer assignments, read-only Gym Profile, Change Password) |

---

## Testing & Verification Commands

```bash
# Run all database & backend test suites (Phase 1 DB verify + Phase 2 Auth/RBAC + Phase 3 Core + Phase 7 E2E)
npm run test:all

# Run production frontend build
npm run build:client
```

---

## Project Documentation

All approved systems analysis and design documents are preserved in `docs/`:

- `docs/gym_mis_requirements_analysis.md`
- `docs/gym_mis_database_design.md`
- `docs/gym_mis_ui_ux_design.md`
- `docs/implementation_plan.md`

---

## Security & Deployment Notes

- **JWT Secret & Transport:** Always deploy behind HTTPS and use a unique, high-entropy `JWT_SECRET` stored in environment variables.
- **Token Revocation:** Logout revokes tokens in an in-memory server denylist (sufficient for single-instance deployment; for multi-instance production deployments, persist revoked tokens in SQLite or Redis).
- **Database Backups:** Schedule periodic copies of `database/gym_mis.sqlite` using SQLite's `.backup` command while WAL mode is enabled.
