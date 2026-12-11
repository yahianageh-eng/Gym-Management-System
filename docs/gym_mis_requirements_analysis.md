# Gym Management System (MIS) — Requirements & Systems Analysis

> [!NOTE]
> **Scope Philosophy:** This specification is scoped as a clean, practical **student MIS application** built for gym staff. It prioritizes core operational workflows, data integrity, and management reporting while intentionally excluding enterprise-level complexity (e.g., biometric turnstiles, multi-branch replication, payroll engines, and automated payment gateways).

---

## 1. Problem Statement

Small and mid-sized gyms often rely on paper logs, scattered spreadsheets, or ad-hoc messaging to manage daily operations. This manual approach creates several operational and management problems:

- **Missed Renewals & Revenue Leakage:** Staff cannot easily see which member subscriptions have expired or are about to expire, allowing expired members to continue using facilities without renewing.
- **Payment Discrepancies:** Tracking cash, card, and bank-transfer payments manually leads to missing receipts, duplicate entries, and inaccurate monthly revenue totals.
- **Fragmented Member & Trainer Records:** Looking up a member's active plan, contact information, or assigned trainer requires cross-referencing multiple files.
- **Lack of Management Visibility:** Gym managers lack quick, reliable summaries of active member counts, popular plans, trainer workloads, and monthly income to support decision-making.

A centralized **Gym Management Information System (MIS)** solves these issues by providing a single structured database and role-based interface for daily operations and management reporting.

---

## 2. Project Objectives

1. **Centralize Records:** Maintain a single source of truth for members, membership plans, subscriptions, payments, and trainers.
2. **Automate Subscription Lifecycle:** Automatically calculate subscription end dates from plan durations and track subscription statuses (`Active`, `Expired`, `Cancelled`).
3. **Ensure Accurate Payment Tracking:** Link every payment directly to a subscription with payment method, date, amount, and the staff member who recorded it.
4. **Streamline Trainer Assignments:** Track which trainers are assigned to which members and monitor trainer workload.
5. **Deliver Actionable MIS Reports:** Provide dashboard metrics and basic reports (active vs. expired members, expiring-soon alerts, monthly revenue, and plan popularity).
6. **Enforce Data Integrity & Access Control:** Restrict sensitive actions (e.g., editing plans, managing staff accounts, viewing financial reports) to authorized roles.

---

## 3. Stakeholders and User Roles

To keep the system focused and achievable for a student MIS project, only **internal gym staff** log into the application. Members and trainers are managed as records rather than separate self-service portals.

| Stakeholder | System User? | Role / Interest |
| :--- | :--- | :--- |
| **Gym Admin (Manager)** | Yes (`Admin` role) | Full system access: manages staff accounts, creates/edits membership plans, manages trainers, oversees all member/subscription/payment records, and views financial/MIS reports. |
| **Front-Desk Staff (Receptionist)** | Yes (`Staff` role) | Day-to-day operations: registers members, creates/renews subscriptions, records payments, assigns trainers, and checks membership status. Cannot delete records, alter plan pricing, or manage staff users. |
| **Gym Members** | No (Indirect) | Customers who purchase plans, make payments, and optionally work with trainers. Benefit from faster registration, accurate billing, and timely renewal reminders. |
| **Trainers** | No (Indirect) | Gym coaches assigned to members. Benefit from clear client lists and specialization tracking. |
| **Gym Owner** | Optional (uses `Admin`) | Reviews periodic MIS reports on revenue, retention, and plan performance. |

---

## 4. Functional Requirements

### 4.1 Authentication & User Management
- **FR-01:** Staff users must log in with a unique username and password.
- **FR-02:** The system must enforce role-based access control (`Admin` vs. `Staff`).
- **FR-03:** Admins can create, update, and deactivate staff accounts and reset passwords.

### 4.2 Member Management
- **FR-04:** Staff can register new members with personal details, contact info, and an emergency contact.
- **FR-05:** Staff can search and filter members by name, phone number, email, or membership status (`Active`, `Inactive`).
- **FR-06:** Staff can view a member's complete profile, including subscription history, payment history, and assigned trainer.
- **FR-07:** Staff can update member contact details and deactivate members (soft delete).

### 4.3 Membership Plan Management
- **FR-08:** Admins can create membership plans specifying plan name, description, duration (in days), and price.
- **FR-09:** Admins can update plan details or deactivate plans that are no longer offered without affecting existing subscriptions.
- **FR-10:** Staff can view all active plans when enrolling or renewing a member.

### 4.4 Subscription Management
- **FR-11:** Staff can assign a membership plan to a member by creating a subscription with a start date; the system automatically calculates the end date based on the plan's duration.
- **FR-12:** The system must track subscription status (`Active`, `Expired`, `Cancelled`) and automatically treat subscriptions past their end date as `Expired`.
- **FR-13:** Staff can renew an expiring or expired member by creating a new subscription record (preserving historical records).
- **FR-14:** Staff/Admins can cancel an active subscription with a recorded reason/status change.

### 4.5 Payment Management
- **FR-15:** Staff can record a payment linked to a specific subscription, specifying amount, payment date, payment method (`Cash`, `Card`, `Bank Transfer`), and optional reference number.
- **FR-16:** The system must display payment history per member and per subscription.
- **FR-17:** Staff can generate/view a simple printable payment receipt summary.
- **FR-18:** Admins can mark a payment as `Refunded` or `Voided` (rather than deleting it) for auditability.

### 4.6 Trainer Management
- **FR-19:** Admins can add, edit, and deactivate trainer profiles (name, contact info, specialization, hire date).
- **FR-20:** Staff can assign an active trainer to an active member and record the assignment start/end dates.
- **FR-21:** Staff can view all members currently assigned to a specific trainer.

### 4.7 Dashboard & MIS Reporting
- **FR-22:** The dashboard must display key KPIs: total active members, active subscriptions, subscriptions expiring within 7 days, and current month's total revenue.
- **FR-23:** Admins can generate filtered reports by date range:
  - Revenue report (total revenue grouped by payment method or membership plan).
  - Expiring & expired memberships report.
  - Trainer workload report (number of active assigned members per trainer).

---

## 5. Non-Functional Requirements

| Category | Requirement |
| :--- | :--- |
| **Usability** | Clean, form-driven UI suitable for front-desk staff with minimal training; registering a member and recording a subscription should take under 2 minutes. |
| **Performance** | Standard search, list, and report queries should respond in under 2 seconds for a typical small-gym dataset (up to ~10,000 members and ~50,000 payment records). |
| **Security** | Passwords must be stored using strong one-way hashing (e.g., bcrypt/Argon2). All routes/actions must validate user session and role permissions server-side. Parameterized queries must be used to prevent SQL injection. |
| **Data Integrity** | Foreign key constraints must be enforced at the database level. Financial and historical records (payments, past subscriptions) must never be hard-deleted. |
| **Reliability & Backup** | Database should support simple periodic backups (e.g., daily SQL dump) so gym data can be restored in case of hardware failure. |
| **Maintainability** | Modular code structure (e.g., MVC or layered architecture) with clear separation between UI, business logic, and database access so students can easily extend or debug it. |

---

## 6. System Modules

1. **Authentication & User Management Module** — Login/logout, session handling, staff account management, and role permissions.
2. **Member Management Module** — Member registration, profile viewing, search/filtering, and status management.
3. **Membership Plan Module** — Catalog of gym packages (e.g., Monthly, Quarterly, Annual) with duration and pricing.
4. **Subscription Module** — Enrolling members into plans, renewal handling, expiry tracking, and cancellation.
5. **Payment Module** — Recording payments, viewing billing history, receipt views, and refund/void status updates.
6. **Trainer & Assignment Module** — Managing trainer profiles and assigning/unassigning trainers to members.
7. **Dashboard & MIS Reporting Module** — Operational KPIs, expiring-soon alerts, and management reports.

---

## 7. CRUD Operations by Module

> [!IMPORTANT]
> **Soft Delete Policy:** In MIS applications, deleting records tied to financial or membership history breaks reporting. Where marked **Soft Delete**, the system toggles `is_active = false` or `status = 'Inactive'/'Cancelled'` instead of removing the database row.

| Module | Create | Read | Update | Delete |
| :--- | :--- | :--- | :--- | :--- |
| **Users (Staff)** | Admin creates staff account | Admin lists/views staff accounts | Admin edits profile, role, or resets password | **Soft Delete** (deactivate account; cannot delete self) |
| **Members** | Staff registers new member | Staff/Admin searches, filters, views full member profile | Staff/Admin updates contact info, emergency contact, status | **Soft Delete** (mark member `Inactive`; hard delete blocked if subscriptions exist) |
| **Membership Plans** | Admin creates new plan | Staff/Admin lists active plans; Admin views all plans | Admin edits name, description, duration, or price | **Soft Delete** (deactivate plan so new signups cannot select it; existing subscriptions remain intact) |
| **Subscriptions** | Staff creates new subscription or renewal | Staff/Admin views active, expiring, expired, and historical subscriptions | Staff/Admin updates status (`Cancelled`) or adjusts end date (Admin only) | **No Hard Delete** (use `Cancelled` status to preserve history) |
| **Payments** | Staff records payment against a subscription | Staff/Admin views payment history & receipt; Admin views revenue totals | Admin updates status (`Refunded`/`Voided`) or notes | **No Hard Delete** (financial audit trail must remain intact) |
| **Trainers** | Admin adds new trainer | Staff/Admin lists trainers, specializations, and assigned members | Admin updates trainer info, specialization, or status | **Soft Delete** (mark trainer `Inactive`; active assignments must be ended first) |
| **Trainer Assignments** | Staff assigns a trainer to a member | Staff/Admin views member's trainer and trainer's client list | Staff/Admin updates end date, notes, or marks assignment `Ended` | **Soft Delete** (mark `Ended` with `end_date` to keep assignment history) |

---

## 8. Business Rules and Validation Requirements

### 8.1 Core Business Rules
- **BR-01 (No Overlapping Active Subscriptions):** A member can have at most **one `Active` subscription** at a time. Renewing early either queues the next subscription to start after the current `end_date` or requires cancelling/expiring the current one first.
- **BR-02 (Auto-Calculated End Date):** When a subscription is created, `end_date` is automatically calculated as `start_date + MembershipPlan.duration_days`.
- **BR-03 (Price Snapshot):** When a subscription is created, the plan's current price is copied into `Subscriptions.price_snapshot`. Future edits to `MembershipPlans.price` must **never** retroactively change existing subscriptions or past revenue reports.
- **BR-04 (Full Payment Enforcement — Recommended Default):** Each subscription requires a payment equal to `price_snapshot` to be considered fully paid (see Section 14 if partial/installment payments are desired).
- **BR-05 (Active Entities Only):** New subscriptions can only reference an `Active` member and an `Active` plan. New trainer assignments can only reference an `Active` member (with an active subscription) and an `Active` trainer.
- **BR-06 (Single Active Trainer per Member):** A member can have at most **one `Active` trainer assignment** at a time (simplifies management while still keeping full history of past trainers).
- **BR-07 (Referential & Audit Protection):** Records with dependent transactions (plans with subscriptions, members with payments, staff who recorded payments) cannot be hard-deleted.

### 8.2 Input Validation Rules
- **Members & Trainers:** `full_name` required (2–100 chars); `phone` required and unique (valid phone format); `email` optional or required, must be valid email format and unique if provided; `date_of_birth` must be in the past.
- **Membership Plans:** `plan_name` required and unique; `duration_days` must be a positive integer (`>= 1`); `price` must be a non-negative decimal (`>= 0.00`).
- **Subscriptions:** `start_date` required; `end_date` must be strictly greater than `start_date`; `status` restricted to enum (`Active`, `Expired`, `Cancelled`).
- **Payments:** `amount` must be strictly positive (`> 0.00`); `payment_date` cannot be a future date; `payment_method` restricted to enum (`Cash`, `Card`, `Bank Transfer`); `payment_status` restricted to enum (`Completed`, `Refunded`, `Voided`).
- **Users:** `username` unique (alphanumeric, 3–30 chars); `password` minimum 8 characters before hashing; `role` restricted to (`Admin`, `Staff`).

---

## 9. Database Entities and Attributes

### 1. `Users` (System Staff)
| Attribute | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `user_id` | INT | PK, Auto-Increment | Unique staff user ID |
| `full_name` | VARCHAR(100) | NOT NULL | Staff member's full name |
| `username` | VARCHAR(50) | UNIQUE, NOT NULL | Login username |
| `password_hash` | VARCHAR(255) | NOT NULL | Hashed password |
| `role` | ENUM | NOT NULL | `'Admin'` or `'Staff'` |
| `is_active` | BOOLEAN | NOT NULL, DEFAULT TRUE | Account status |
| `created_at` | TIMESTAMP | NOT NULL | Account creation timestamp |

### 2. `Members`
| Attribute | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `member_id` | INT | PK, Auto-Increment | Unique member ID |
| `full_name` | VARCHAR(100) | NOT NULL | Member's full name |
| `gender` | ENUM | NULL | `'Male'`, `'Female'`, `'Other'` |
| `date_of_birth` | DATE | NULL | Birth date |
| `phone` | VARCHAR(20) | UNIQUE, NOT NULL | Primary phone number |
| `email` | VARCHAR(100) | UNIQUE, NULL | Email address |
| `address` | VARCHAR(255) | NULL | Home address |
| `emergency_contact` | VARCHAR(100) | NOT NULL | Emergency contact name & phone |
| `join_date` | DATE | NOT NULL | Date member first joined |
| `status` | ENUM | NOT NULL, DEFAULT `'Active'` | `'Active'` or `'Inactive'` |
| `created_at` | TIMESTAMP | NOT NULL | Record creation timestamp |

### 3. `MembershipPlans`
| Attribute | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `plan_id` | INT | PK, Auto-Increment | Unique plan ID |
| `plan_name` | VARCHAR(100) | UNIQUE, NOT NULL | e.g., "Monthly Standard", "Annual VIP" |
| `description` | TEXT | NULL | Included benefits/notes |
| `duration_days` | INT | NOT NULL | Length of plan in days (e.g., 30, 90, 365) |
| `price` | DECIMAL(10,2) | NOT NULL | Current plan fee |
| `is_active` | BOOLEAN | NOT NULL, DEFAULT TRUE | Whether plan is available for new signups |
| `created_at` | TIMESTAMP | NOT NULL | Record creation timestamp |

### 4. `Subscriptions`
| Attribute | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `subscription_id` | INT | PK, Auto-Increment | Unique subscription ID |
| `member_id` | INT | FK → `Members.member_id`, NOT NULL | Subscribed member |
| `plan_id` | INT | FK → `MembershipPlans.plan_id`, NOT NULL | Selected plan |
| `start_date` | DATE | NOT NULL | Subscription start date |
| `end_date` | DATE | NOT NULL | Calculated expiry date |
| `price_snapshot` | DECIMAL(10,2) | NOT NULL | Plan price at time of enrollment |
| `status` | ENUM | NOT NULL | `'Active'`, `'Expired'`, `'Cancelled'` |
| `created_by` | INT | FK → `Users.user_id`, NOT NULL | Staff user who created the record |
| `created_at` | TIMESTAMP | NOT NULL | Record creation timestamp |

### 5. `Payments`
| Attribute | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `payment_id` | INT | PK, Auto-Increment | Unique payment/receipt ID |
| `subscription_id` | INT | FK → `Subscriptions.subscription_id`, NOT NULL | Subscription being paid for |
| `amount` | DECIMAL(10,2) | NOT NULL | Amount paid |
| `payment_date` | DATETIME | NOT NULL | Date and time payment was received |
| `payment_method` | ENUM | NOT NULL | `'Cash'`, `'Card'`, `'Bank Transfer'` |
| `payment_status` | ENUM | NOT NULL, DEFAULT `'Completed'` | `'Completed'`, `'Refunded'`, `'Voided'` |
| `reference_number` | VARCHAR(100) | NULL | Optional receipt/transfer reference |
| `recorded_by` | INT | FK → `Users.user_id`, NOT NULL | Staff user who recorded the payment |
| `notes` | VARCHAR(255) | NULL | Optional remarks |

### 6. `Trainers`
| Attribute | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `trainer_id` | INT | PK, Auto-Increment | Unique trainer ID |
| `full_name` | VARCHAR(100) | NOT NULL | Trainer's full name |
| `phone` | VARCHAR(20) | UNIQUE, NOT NULL | Primary phone number |
| `email` | VARCHAR(100) | UNIQUE, NULL | Email address |
| `specialization` | VARCHAR(100) | NOT NULL | e.g., "Strength", "Cardio", "Yoga" |
| `hire_date` | DATE | NOT NULL | Date trainer joined the gym |
| `status` | ENUM | NOT NULL, DEFAULT `'Active'` | `'Active'` or `'Inactive'` |

### 7. `TrainerAssignments`
| Attribute | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `assignment_id` | INT | PK, Auto-Increment | Unique assignment ID |
| `member_id` | INT | FK → `Members.member_id`, NOT NULL | Assigned member |
| `trainer_id` | INT | FK → `Trainers.trainer_id`, NOT NULL | Assigned trainer |
| `start_date` | DATE | NOT NULL | Assignment start date |
| `end_date` | DATE | NULL | Assignment end date (NULL while active) |
| `status` | ENUM | NOT NULL, DEFAULT `'Active'` | `'Active'` or `'Ended'` |
| `notes` | VARCHAR(255) | NULL | Optional training goal/notes |

---

## 10. Relationships Between Entities

| Relationship | Cardinality | Foreign Key | Delete Rule | Explanation |
| :--- | :--- | :--- | :--- | :--- |
| `Members` → `Subscriptions` | **1 : N** | `Subscriptions.member_id` | `RESTRICT` | One member can have many subscriptions over time (initial + renewals); each subscription belongs to one member. |
| `MembershipPlans` → `Subscriptions` | **1 : N** | `Subscriptions.plan_id` | `RESTRICT` | One plan can be selected by many subscriptions; each subscription references one plan. |
| `Subscriptions` → `Payments` | **1 : N** | `Payments.subscription_id` | `RESTRICT` | One subscription has one or more payment records (supports future refunds/adjustments or partial payments cleanly); each payment belongs to one subscription. |
| `Members` ↔ `Trainers` (via `TrainerAssignments`) | **M : N** (resolved into two **1 : N**) | `TrainerAssignments.member_id`, `TrainerAssignments.trainer_id` | `RESTRICT` | A trainer can coach many members, and a member may work with different trainers over time. `TrainerAssignments` resolves the M:N relationship in 3NF and preserves history. |
| `Users` → `Subscriptions` | **1 : N** | `Subscriptions.created_by` | `RESTRICT` | Tracks which staff member created each subscription for accountability. |
| `Users` → `Payments` | **1 : N** | `Payments.recorded_by` | `RESTRICT` | Tracks which staff member collected/recorded each payment for financial auditability. |

---

## 11. Proposed ERD Structure

```mermaid
erDiagram
    USERS {
        int user_id PK
        string full_name
        string username UK
        string password_hash
        enum role
        boolean is_active
        timestamp created_at
    }

    MEMBERS {
        int member_id PK
        string full_name
        enum gender
        date date_of_birth
        string phone UK
        string email UK
        string address
        string emergency_contact
        date join_date
        enum status
        timestamp created_at
    }

    MEMBERSHIP_PLANS {
        int plan_id PK
        string plan_name UK
        text description
        int duration_days
        decimal price
        boolean is_active
        timestamp created_at
    }

    SUBSCRIPTIONS {
        int subscription_id PK
        int member_id FK
        int plan_id FK
        date start_date
        date end_date
        decimal price_snapshot
        enum status
        int created_by FK
        timestamp created_at
    }

    PAYMENTS {
        int payment_id PK
        int subscription_id FK
        decimal amount
        datetime payment_date
        enum payment_method
        enum payment_status
        string reference_number
        int recorded_by FK
        string notes
    }

    TRAINERS {
        int trainer_id PK
        string full_name
        string phone UK
        string email UK
        string specialization
        date hire_date
        enum status
    }

    TRAINER_ASSIGNMENTS {
        int assignment_id PK
        int member_id FK
        int trainer_id FK
        date start_date
        date end_date
        enum status
        string notes
    }

    MEMBERS ||--o{ SUBSCRIPTIONS : "has"
    MEMBERSHIP_PLANS ||--o{ SUBSCRIPTIONS : "defines"
    SUBSCRIPTIONS ||--o{ PAYMENTS : "paid_by"
    USERS ||--o{ SUBSCRIPTIONS : "creates"
    USERS ||--o{ PAYMENTS : "records"
    MEMBERS ||--o{ TRAINER_ASSIGNMENTS : "enrolled_in"
    TRAINERS ||--o{ TRAINER_ASSIGNMENTS : "assigned_to"
```

---

## 12. Main System Workflows

### Workflow 1: New Member Onboarding, Subscription & Payment
1. Staff searches by phone/email to verify the member does not already exist.
2. Staff creates the `Members` record.
3. Staff selects an active `MembershipPlan` and enters the `start_date`.
4. System calculates `end_date`, copies `price_snapshot`, and creates an `Active` `Subscriptions` record.
5. Staff records the `Payments` entry (amount, method, reference) linked to that subscription and displays a receipt summary.

```mermaid
flowchart LR
    A["Staff Logs In"] --> B["Check Duplicate Phone/Email"]
    B --> C["Create Member Record"]
    C --> D["Select Active Plan & Start Date"]
    D --> E["Auto-Calculate End Date & Create Subscription"]
    E --> F["Record Payment & Generate Receipt"]
```

### Workflow 2: Subscription Renewal & Expiry Handling
1. On dashboard load (or daily check), the system flags subscriptions where `end_date < today` as `Expired` and highlights subscriptions expiring within 7 days.
2. When a member comes to renew, Staff opens the member's profile and clicks **Renew**.
3. Staff selects the new (or same) plan; if the current subscription is still active, the new `start_date` defaults to `current.end_date + 1 day`; if expired, it defaults to `today`.
4. System creates a new `Subscriptions` record and Staff records the corresponding `Payments` entry.

```mermaid
flowchart LR
    A["View Expiring/Expired List"] --> B["Open Member Profile"]
    B --> C{"Current Plan Still Active?"}
    C -- "Yes" --> D["Set Start Date = Current End Date + 1"]
    C -- "No" --> E["Set Start Date = Today"]
    D --> F["Create New Subscription"]
    E --> F
    F --> G["Record Renewal Payment"]
```

### Workflow 3: Trainer Assignment & Reassignment
1. Staff opens an active member's profile and chooses **Assign Trainer**.
2. System checks whether the member has an active subscription and an existing active trainer assignment.
3. If an active assignment already exists, Staff confirms ending the previous assignment (`status = 'Ended'`, `end_date = today`).
4. System creates a new `Active` record in `TrainerAssignments` linking the member and selected active trainer.

### Workflow 4: MIS Reporting (Admin)
1. Admin navigates to the **Reports** module and selects a report type (Revenue, Expiring Memberships, or Trainer Workload) and date range.
2. System queries normalized tables (filtering out `Voided`/`Refunded` payments for net revenue) and displays summary totals plus a detailed table (optionally exportable to CSV).

---

## 13. Explanation of Key Design Decisions

1. **Staff-Only Login (`Admin` & `Staff`) Instead of Member/Trainer Portals:**
   Adding member self-service portals, password resets, and online payment gateways triples development complexity without adding MIS value. A staff-operated MIS is standard for small gyms and keeps a student project clean and finishable.
2. **Separate `Subscriptions` Entity (Instead of Storing Plan Directly on `Members`):**
   Storing `plan_id` directly on `Members` would overwrite history every time a member renews. A separate `Subscriptions` table enables renewal history, retention analysis, and clean linking to `Payments`.
3. **Price Snapshot (`price_snapshot`) on `Subscriptions`:**
   If a gym raises its Monthly Plan from \$50 to \$60 next year, historical subscriptions and revenue reports must still reflect \$50. Snapshotting the price at enrollment guarantees financial accuracy.
4. **`TrainerAssignments` Bridge Table (Instead of a Single `trainer_id` on `Members`):**
   Using a lightweight bridge table satisfies Third Normal Form (3NF), cleanly handles trainer changes over time without losing history, and is a strong design point in academic MIS/database grading.
5. **Soft Deletes & Audit Columns (`created_by`, `recorded_by`):**
   Preventing hard deletes on financial/historical tables and recording which staff member entered each transaction are core MIS best practices that require minimal extra code.
6. **Excluding Enterprise Features:**
   Biometric/RFID check-in hardware, automated SMS/email gateways, multi-branch tenancy, equipment maintenance tracking, and staff payroll were deliberately left out to avoid scope creep.

---

## 14. Missing Requirements & Clarifying Questions

Before moving to database schema SQL and application design, the following gaps should be clarified:

1. **Partial Payments / Installments:** Can a member pay for a subscription in multiple installments (e.g., half now, half later), or must every subscription be paid in full upfront? *(Our ERD already supports 1:N `Subscriptions → Payments`, so adding partial payments only requires tracking `Paid` / `Partially Paid` / `Unpaid` balance logic.)*
2. **Subscription Freeze / Hold:** Do you need the ability to pause/freeze a member's subscription (e.g., for travel or injury) and automatically extend the `end_date`?
3. **Member Check-In / Attendance Tracking:** Should front-desk staff log daily member visits (a simple `Attendance` table with `member_id` and `check_in_time`), or is attendance outside your project scope?
4. **Trainer Fees & Capacity Limits:** Does assigning a personal trainer carry an extra fee beyond the membership plan, and should trainers have a maximum active client limit?
5. **Discounts / Promotions:** Can staff apply ad-hoc discounts to a subscription price, or are plan prices fixed?
6. **Technical Constraints:** Do you have a required tech stack for your course (e.g., PHP/MySQL, Python/Django/Flask + SQLite/PostgreSQL, C#/.NET + SQL Server, Node.js/React, or Java)?
