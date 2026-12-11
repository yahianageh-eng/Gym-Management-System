# Gym Management System (MIS) — Relational Database Design

> [!NOTE]
> **Target SQL Dialect:** Standard **MySQL 8.0+ (`InnoDB`, `utf8mb4`)**, which is widely used in student MIS projects and natively enforces `FOREIGN KEY`, `CHECK`, and `ENUM` constraints. Adaptation notes for PostgreSQL and SQLite are included at the end.

---

## 1. Overview of Database Tables

The database consists of **7 normalized tables** aligned with the approved requirements:

| # | Table Name | Category | Purpose |
| :--- | :--- | :--- | :--- |
| 1 | `users` | Security / Audit | Stores gym staff accounts (`Admin`, `Staff`) for login and transaction accountability. |
| 2 | `members` | Core Master | Stores gym customer profiles and contact/emergency details. |
| 3 | `membership_plans` | Core Master | Catalog of available membership packages, durations, and current prices. |
| 4 | `subscriptions` | Transactional | Links a member to a plan for a specific date range, capturing price snapshot and lifecycle status. |
| 5 | `payments` | Transactional | Financial ledger recording payments, methods, references, and refund/void statuses against subscriptions. |
| 6 | `trainers` | Core Master | Stores gym trainer profiles, specializations, and employment status. |
| 7 | `trainer_assignments` | Associative (Bridge) | Resolves the M:N relationship between members and trainers while preserving assignment history. |

---

## 2. Tables, Keys, and Column Data Types

### 2.1 `users`
| Column | Data Type | Key | Constraints | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `user_id` | `INT UNSIGNED` | **PK** | `AUTO_INCREMENT` | Unique staff identifier |
| `full_name` | `VARCHAR(100)` | | `NOT NULL` | Staff member's display name |
| `username` | `VARCHAR(50)` | **UK** | `NOT NULL, UNIQUE` | Login identifier |
| `password_hash` | `VARCHAR(255)` | | `NOT NULL` | Bcrypt/Argon2 password hash |
| `role` | `ENUM('Admin','Staff')` | | `NOT NULL, DEFAULT 'Staff'` | Role-based access control |
| `is_active` | `BOOLEAN` | | `NOT NULL, DEFAULT TRUE` | Soft-delete flag |
| `created_at` | `TIMESTAMP` | | `NOT NULL, DEFAULT CURRENT_TIMESTAMP` | Creation timestamp |
| `updated_at` | `TIMESTAMP` | | `NOT NULL, ON UPDATE CURRENT_TIMESTAMP` | Last modification timestamp |

### 2.2 `members`
| Column | Data Type | Key | Constraints | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `member_id` | `INT UNSIGNED` | **PK** | `AUTO_INCREMENT` | Unique member identifier |
| `full_name` | `VARCHAR(100)` | | `NOT NULL` | Member's full name |
| `gender` | `ENUM('Male','Female','Other')` | | `NULL` | Optional demographic field |
| `date_of_birth` | `DATE` | | `NULL` | Birth date |
| `phone` | `VARCHAR(20)` | **UK** | `NOT NULL, UNIQUE` | Primary contact & duplicate check |
| `email` | `VARCHAR(100)` | **UK** | `NULL, UNIQUE` | Optional unique email |
| `address` | `VARCHAR(255)` | | `NULL` | Residential address |
| `emergency_contact` | `VARCHAR(100)` | | `NOT NULL` | Emergency contact name/phone |
| `join_date` | `DATE` | | `NOT NULL` | Initial registration date |
| `status` | `ENUM('Active','Inactive')` | | `NOT NULL, DEFAULT 'Active'` | Soft-delete / account status |
| `created_at` | `TIMESTAMP` | | `NOT NULL, DEFAULT CURRENT_TIMESTAMP` | Creation timestamp |
| `updated_at` | `TIMESTAMP` | | `NOT NULL, ON UPDATE CURRENT_TIMESTAMP` | Last modification timestamp |

### 2.3 `membership_plans`
| Column | Data Type | Key | Constraints | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `plan_id` | `INT UNSIGNED` | **PK** | `AUTO_INCREMENT` | Unique plan identifier |
| `plan_name` | `VARCHAR(100)` | **UK** | `NOT NULL, UNIQUE` | Package title (e.g., "Monthly Standard") |
| `description` | `TEXT` | | `NULL` | Benefits and access scope |
| `duration_days` | `INT UNSIGNED` | | `NOT NULL, CHECK (duration_days >= 1)` | Used to auto-calculate `end_date` |
| `price` | `DECIMAL(10,2)` | | `NOT NULL, CHECK (price >= 0.00)` | Exact currency representation |
| `is_active` | `BOOLEAN` | | `NOT NULL, DEFAULT TRUE` | Hides retired plans from new signups |
| `created_at` | `TIMESTAMP` | | `NOT NULL, DEFAULT CURRENT_TIMESTAMP` | Creation timestamp |
| `updated_at` | `TIMESTAMP` | | `NOT NULL, ON UPDATE CURRENT_TIMESTAMP` | Last modification timestamp |

### 2.4 `subscriptions`
| Column | Data Type | Key | Constraints | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `subscription_id` | `INT UNSIGNED` | **PK** | `AUTO_INCREMENT` | Unique subscription identifier |
| `member_id` | `INT UNSIGNED` | **FK** | `NOT NULL` → `members(member_id)` | Subscribed member |
| `plan_id` | `INT UNSIGNED` | **FK** | `NOT NULL` → `membership_plans(plan_id)` | Selected plan |
| `start_date` | `DATE` | | `NOT NULL` | Subscription effective start |
| `end_date` | `DATE` | | `NOT NULL, CHECK (end_date > start_date)` | Subscription expiry date |
| `price_snapshot` | `DECIMAL(10,2)` | | `NOT NULL, CHECK (price_snapshot >= 0.00)` | Frozen plan price at enrollment |
| `status` | `ENUM('Active','Expired','Cancelled')` | | `NOT NULL, DEFAULT 'Active'` | Lifecycle status |
| `created_by` | `INT UNSIGNED` | **FK** | `NOT NULL` → `users(user_id)` | Staff who created the subscription |
| `created_at` | `TIMESTAMP` | | `NOT NULL, DEFAULT CURRENT_TIMESTAMP` | Creation timestamp |
| `updated_at` | `TIMESTAMP` | | `NOT NULL, ON UPDATE CURRENT_TIMESTAMP` | Last modification timestamp |

### 2.5 `payments`
| Column | Data Type | Key | Constraints | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `payment_id` | `INT UNSIGNED` | **PK** | `AUTO_INCREMENT` | Unique payment / receipt ID |
| `subscription_id` | `INT UNSIGNED` | **FK** | `NOT NULL` → `subscriptions(subscription_id)` | Target subscription |
| `amount` | `DECIMAL(10,2)` | | `NOT NULL, CHECK (amount > 0.00)` | Exact monetary amount paid |
| `payment_date` | `DATETIME` | | `NOT NULL, DEFAULT CURRENT_TIMESTAMP` | Timestamp payment was received |
| `payment_method` | `ENUM('Cash','Card','Bank Transfer')` | | `NOT NULL` | Mode of payment |
| `payment_status` | `ENUM('Completed','Refunded','Voided')` | | `NOT NULL, DEFAULT 'Completed'` | Audit status (no hard deletes) |
| `reference_number` | `VARCHAR(100)` | | `NULL` | Optional card/transfer ref |
| `recorded_by` | `INT UNSIGNED` | **FK** | `NOT NULL` → `users(user_id)` | Staff who recorded the payment |
| `notes` | `VARCHAR(255)` | | `NULL` | Optional remarks / refund reason |
| `created_at` | `TIMESTAMP` | | `NOT NULL, DEFAULT CURRENT_TIMESTAMP` | Creation timestamp |

### 2.6 `trainers`
| Column | Data Type | Key | Constraints | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `trainer_id` | `INT UNSIGNED` | **PK** | `AUTO_INCREMENT` | Unique trainer identifier |
| `full_name` | `VARCHAR(100)` | | `NOT NULL` | Trainer's full name |
| `phone` | `VARCHAR(20)` | **UK** | `NOT NULL, UNIQUE` | Primary contact number |
| `email` | `VARCHAR(100)` | **UK** | `NULL, UNIQUE` | Optional unique email |
| `specialization` | `VARCHAR(100)` | | `NOT NULL` | Coaching focus (e.g., Strength, Yoga) |
| `hire_date` | `DATE` | | `NOT NULL` | Date hired |
| `status` | `ENUM('Active','Inactive')` | | `NOT NULL, DEFAULT 'Active'` | Soft-delete / employment status |
| `created_at` | `TIMESTAMP` | | `NOT NULL, DEFAULT CURRENT_TIMESTAMP` | Creation timestamp |
| `updated_at` | `TIMESTAMP` | | `NOT NULL, ON UPDATE CURRENT_TIMESTAMP` | Last modification timestamp |

### 2.7 `trainer_assignments`
| Column | Data Type | Key | Constraints | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `assignment_id` | `INT UNSIGNED` | **PK** | `AUTO_INCREMENT` | Unique assignment identifier |
| `member_id` | `INT UNSIGNED` | **FK** | `NOT NULL` → `members(member_id)` | Assigned member |
| `trainer_id` | `INT UNSIGNED` | **FK** | `NOT NULL` → `trainers(trainer_id)` | Assigned trainer |
| `start_date` | `DATE` | | `NOT NULL` | Date coaching began |
| `end_date` | `DATE` | | `NULL, CHECK (end_date IS NULL OR end_date >= start_date)` | Date coaching ended (`NULL` if active) |
| `status` | `ENUM('Active','Ended')` | | `NOT NULL, DEFAULT 'Active'` | Assignment status |
| `notes` | `VARCHAR(255)` | | `NULL` | Fitness goals or reassignment notes |
| `created_at` | `TIMESTAMP` | | `NOT NULL, DEFAULT CURRENT_TIMESTAMP` | Creation timestamp |
| `updated_at` | `TIMESTAMP` | | `NOT NULL, ON UPDATE CURRENT_TIMESTAMP` | Last modification timestamp |

---

## 3. Relationships, Cardinality & Rationale

All foreign keys use `ON DELETE RESTRICT ON UPDATE CASCADE` to protect historical and financial records from accidental deletion (Business Rule **BR-07**).

| # | Parent → Child | Cardinality | Foreign Key | Why This Relationship Is Needed |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `members` → `subscriptions` | **1 : N** | `subscriptions.member_id` | A member renews their membership multiple times over their lifetime. Separating subscriptions from members preserves full renewal history, allows expiry tracking, and prevents overwriting past plans. |
| 2 | `membership_plans` → `subscriptions` | **1 : N** | `subscriptions.plan_id` | Many subscriptions reference the same plan definition (e.g., "Monthly Standard"). This enables plan popularity reporting and avoids duplicating plan names/descriptions on every enrollment. |
| 3 | `subscriptions` → `payments` | **1 : N** | `payments.subscription_id` | Every payment must be tied to a specific subscription so staff know *what* was paid for. Making it 1:N (instead of 1:1) cleanly supports refunds/re-payments or future installment payments without changing the schema. |
| 4 | `members` → `trainer_assignments` | **1 : N** | `trainer_assignments.member_id` | Part of resolving the **M:N** relationship between members and trainers. A member may switch trainers over time; keeping past rows with `status = 'Ended'` preserves coaching history. |
| 5 | `trainers` → `trainer_assignments` | **1 : N** | `trainer_assignments.trainer_id` | Second half of the **M:N** resolution. One trainer coaches many members simultaneously, enabling trainer client lists and workload reports (`COUNT(*)` of active assignments per trainer). |
| 6 | `users` → `subscriptions` | **1 : N** | `subscriptions.created_by` | Audit trail: identifies which staff member enrolled or renewed a member if a billing or date discrepancy arises. |
| 7 | `users` → `payments` | **1 : N** | `payments.recorded_by` | Financial accountability: identifies which receptionist collected cash or logged a card/bank payment for end-of-day cash reconciliation. |

---

## 4. Normalization Considerations (1NF → 3NF)

This schema is designed to satisfy **Third Normal Form (3NF)** while making one deliberate, documented MIS exception for historical accuracy:

- **First Normal Form (1NF):**
  - Every table has a single atomic surrogate primary key (`*_id`).
  - No repeating groups or multi-valued columns (e.g., a member's multiple subscriptions and multiple trainers are stored in child tables, not comma-separated lists).
- **Second Normal Form (2NF):**
  - Because every table uses a single-column surrogate PK, there are no partial dependencies on composite keys.
  - Attributes like `duration_days` and `plan_name` live strictly in `membership_plans`, not repeated in `subscriptions`.
- **Third Normal Form (3NF):**
  - No transitive dependencies: `payments` references `subscription_id` rather than duplicating `member_id` or `plan_id` (both are cleanly derived via `JOIN subscriptions`).
  - Similarly, `trainer_assignments` stores only `member_id` and `trainer_id` rather than copying trainer names or specializations.
- **Intentional MIS Design Choice — `subscriptions.price_snapshot`:**
  - At first glance, storing `price_snapshot` in `subscriptions` when `price` exists in `membership_plans` might look like a transitive dependency. However, `membership_plans.price` represents the *current* catalog price, whereas `subscriptions.price_snapshot` represents the *historical agreed price* at the moment of sale. Because those two facts change independently over time, `price_snapshot` is functionally dependent on `subscription_id` (not `plan_id`), preserving 3NF **and** financial integrity (**BR-03**).
- **Business Rule Enforcement Split (Database vs. Application Layer):**
  - **Enforced in DB:** PK/FK referential integrity, `UNIQUE` constraints (`username`, `phone`, `email`, `plan_name`), `ENUM` domains, `CHECK` constraints (`price >= 0`, `amount > 0`, `end_date > start_date`, `duration_days >= 1`), and `ON DELETE RESTRICT`.
  - **Enforced in Application Layer (or optional Triggers):** Auto-calculating `end_date = start_date + duration_days` (**BR-02**), verifying only `Active` members/plans/trainers are selected (**BR-05**), and ensuring at most one `Active` subscription (**BR-01**) or `Active` trainer assignment (**BR-06**) per member. *(Optional MySQL 8 generated-column unique constraints for BR-01/BR-06 are shown as commented lines in the SQL below.)*

---

## 5. SQL `CREATE TABLE` Statements (MySQL 8.0+)

```sql
-- ============================================================
-- Gym Management System (MIS) — Database Schema (MySQL 8.0+)
-- ============================================================

CREATE DATABASE IF NOT EXISTS gym_mis
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE gym_mis;

-- 1. USERS (System Staff)
CREATE TABLE users (
    user_id        INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    full_name      VARCHAR(100) NOT NULL,
    username       VARCHAR(50)  NOT NULL,
    password_hash  VARCHAR(255) NOT NULL,
    role           ENUM('Admin', 'Staff') NOT NULL DEFAULT 'Staff',
    is_active      BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT uq_users_username UNIQUE (username)
) ENGINE=InnoDB;

-- 2. MEMBERS
CREATE TABLE members (
    member_id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    full_name          VARCHAR(100) NOT NULL,
    gender             ENUM('Male', 'Female', 'Other') NULL,
    date_of_birth      DATE         NULL,
    phone              VARCHAR(20)  NOT NULL,
    email              VARCHAR(100) NULL,
    address            VARCHAR(255) NULL,
    emergency_contact  VARCHAR(100) NOT NULL,
    join_date          DATE         NOT NULL,
    status             ENUM('Active', 'Inactive') NOT NULL DEFAULT 'Active',
    created_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT uq_members_phone UNIQUE (phone),
    CONSTRAINT uq_members_email UNIQUE (email),
    INDEX idx_members_status (status),
    INDEX idx_members_full_name (full_name)
) ENGINE=InnoDB;

-- 3. MEMBERSHIP PLANS
CREATE TABLE membership_plans (
    plan_id        INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    plan_name      VARCHAR(100)  NOT NULL,
    description    TEXT          NULL,
    duration_days  INT UNSIGNED  NOT NULL,
    price          DECIMAL(10,2) NOT NULL,
    is_active      BOOLEAN       NOT NULL DEFAULT TRUE,
    created_at     TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at     TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT uq_plans_name UNIQUE (plan_name),
    CONSTRAINT chk_plans_duration CHECK (duration_days >= 1),
    CONSTRAINT chk_plans_price CHECK (price >= 0.00),
    INDEX idx_plans_is_active (is_active)
) ENGINE=InnoDB;

-- 4. SUBSCRIPTIONS
CREATE TABLE subscriptions (
    subscription_id  INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    member_id        INT UNSIGNED  NOT NULL,
    plan_id          INT UNSIGNED  NOT NULL,
    start_date       DATE          NOT NULL,
    end_date         DATE          NOT NULL,
    price_snapshot   DECIMAL(10,2) NOT NULL,
    status           ENUM('Active', 'Expired', 'Cancelled') NOT NULL DEFAULT 'Active',
    created_by       INT UNSIGNED  NOT NULL,
    created_at       TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at       TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    -- Optional DB-level enforcement of BR-01 (at most one 'Active' subscription per member):
    -- active_member_lock INT UNSIGNED GENERATED ALWAYS AS (IF(status = 'Active', member_id, NULL)) STORED,
    -- CONSTRAINT uq_one_active_sub_per_member UNIQUE (active_member_lock),

    CONSTRAINT fk_subscriptions_member
        FOREIGN KEY (member_id) REFERENCES members(member_id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_subscriptions_plan
        FOREIGN KEY (plan_id) REFERENCES membership_plans(plan_id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_subscriptions_user
        FOREIGN KEY (created_by) REFERENCES users(user_id)
        ON DELETE RESTRICT ON UPDATE CASCADE,

    CONSTRAINT chk_subscriptions_dates CHECK (end_date > start_date),
    CONSTRAINT chk_subscriptions_price CHECK (price_snapshot >= 0.00),

    INDEX idx_subscriptions_member_status (member_id, status),
    INDEX idx_subscriptions_status_end_date (status, end_date),
    INDEX idx_subscriptions_plan (plan_id)
) ENGINE=InnoDB;

-- 5. PAYMENTS
CREATE TABLE payments (
    payment_id        INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    subscription_id   INT UNSIGNED  NOT NULL,
    amount            DECIMAL(10,2) NOT NULL,
    payment_date      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    payment_method    ENUM('Cash', 'Card', 'Bank Transfer') NOT NULL,
    payment_status    ENUM('Completed', 'Refunded', 'Voided') NOT NULL DEFAULT 'Completed',
    reference_number  VARCHAR(100)  NULL,
    recorded_by       INT UNSIGNED  NOT NULL,
    notes             VARCHAR(255)  NULL,
    created_at        TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_payments_subscription
        FOREIGN KEY (subscription_id) REFERENCES subscriptions(subscription_id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_payments_user
        FOREIGN KEY (recorded_by) REFERENCES users(user_id)
        ON DELETE RESTRICT ON UPDATE CASCADE,

    CONSTRAINT chk_payments_amount CHECK (amount > 0.00),

    INDEX idx_payments_subscription (subscription_id),
    INDEX idx_payments_status_date (payment_status, payment_date)
) ENGINE=InnoDB;

-- 6. TRAINERS
CREATE TABLE trainers (
    trainer_id      INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    full_name       VARCHAR(100) NOT NULL,
    phone           VARCHAR(20)  NOT NULL,
    email           VARCHAR(100) NULL,
    specialization  VARCHAR(100) NOT NULL,
    hire_date       DATE         NOT NULL,
    status          ENUM('Active', 'Inactive') NOT NULL DEFAULT 'Active',
    created_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT uq_trainers_phone UNIQUE (phone),
    CONSTRAINT uq_trainers_email UNIQUE (email),
    INDEX idx_trainers_status (status)
) ENGINE=InnoDB;

-- 7. TRAINER ASSIGNMENTS
CREATE TABLE trainer_assignments (
    assignment_id  INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    member_id      INT UNSIGNED NOT NULL,
    trainer_id     INT UNSIGNED NOT NULL,
    start_date     DATE         NOT NULL,
    end_date       DATE         NULL,
    status         ENUM('Active', 'Ended') NOT NULL DEFAULT 'Active',
    notes          VARCHAR(255) NULL,
    created_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    -- Optional DB-level enforcement of BR-06 (at most one 'Active' trainer per member):
    -- active_member_lock INT UNSIGNED GENERATED ALWAYS AS (IF(status = 'Active', member_id, NULL)) STORED,
    -- CONSTRAINT uq_one_active_trainer_per_member UNIQUE (active_member_lock),

    CONSTRAINT fk_assignments_member
        FOREIGN KEY (member_id) REFERENCES members(member_id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_assignments_trainer
        FOREIGN KEY (trainer_id) REFERENCES trainers(trainer_id)
        ON DELETE RESTRICT ON UPDATE CASCADE,

    CONSTRAINT chk_assignments_dates CHECK (end_date IS NULL OR end_date >= start_date),

    INDEX idx_assignments_trainer_status (trainer_id, status),
    INDEX idx_assignments_member_status (member_id, status)
) ENGINE=InnoDB;
```

---

## 6. Sample Data for Testing

The sample dataset below exercises all key MIS scenarios:
- Both `Admin` and `Staff` accounts
- Active, expiring-soon, expired-then-renewed, and cancelled subscriptions
- A retired plan (`is_active = FALSE`) still referenced by historical records
- `Completed` and `Refunded` payments across all 3 payment methods
- Trainer reassignment history (one `Ended`, one `Active` assignment for the same member)

```sql
USE gym_mis;

-- 1. Seed Users (passwords are placeholder bcrypt hashes for testing)
INSERT INTO users (full_name, username, password_hash, role, is_active) VALUES
('Sarah Jenkins', 'admin_sarah', '$2b$12$examplehashadmin0000000000000000000000000000000000001', 'Admin', TRUE),
('Omar Khalid',   'staff_omar',  '$2b$12$examplehashstaff0000000000000000000000000000000000002', 'Staff', TRUE),
('Maya Patel',    'staff_maya',  '$2b$12$examplehashstaff0000000000000000000000000000000000003', 'Staff', FALSE);

-- 2. Seed Membership Plans (includes 1 retired plan to test soft-delete behavior)
INSERT INTO membership_plans (plan_name, description, duration_days, price, is_active) VALUES
('Monthly Standard',   'Full gym floor and cardio access for 30 days.',            30,  45.00, TRUE),
('Quarterly Plus',     'Full gym access + group fitness classes for 90 days.',     90, 120.00, TRUE),
('Annual VIP',         '365-day all-access pass + locker + sauna access.',        365, 420.00, TRUE),
('Legacy 30-Day Promo','Discontinued promotional monthly rate.',                   30,  35.00, FALSE);

-- 3. Seed Members
INSERT INTO members (full_name, gender, date_of_birth, phone, email, address, emergency_contact, join_date, status) VALUES
('Alex Rivera',   'Male',   '1995-04-12', '+1-555-0101', 'alex.rivera@example.com',   '12 Oak St',   'Maria Rivera +1-555-0191', '2026-09-01', 'Active'),
('Nadia Hassan',  'Female', '1998-08-23', '+1-555-0102', 'nadia.hassan@example.com',  '45 Pine Ave', 'Tariq Hassan +1-555-0192', '2026-10-15', 'Active'),
('Daniel Brooks', 'Male',   '1990-01-30', '+1-555-0103', 'daniel.brooks@example.com', '88 Maple Rd', 'Claire Brooks +1-555-0193','2026-11-15', 'Active'),
('Lina Chen',     'Female', '2000-06-11', '+1-555-0104', 'lina.chen@example.com',     '7 Cedar Ln',  'Wei Chen +1-555-0194',     '2026-08-10', 'Active'),
('Marcus Cole',   'Male',   '1987-11-05', '+1-555-0105', NULL,                        '101 Birch Ct','Elena Cole +1-555-0195',   '2026-05-01', 'Inactive');

-- 4. Seed Trainers
INSERT INTO trainers (full_name, phone, email, specialization, hire_date, status) VALUES
('Coach David Vance', '+1-555-0201', 'david.vance@gym.com', 'Strength & Conditioning', '2024-03-01', 'Active'),
('Coach Sofia Rossi', '+1-555-0202', 'sofia.rossi@gym.com', 'HIIT & Cardio',           '2025-01-15', 'Active'),
('Coach Liam Grant',  '+1-555-0203', 'liam.grant@gym.com',  'Mobility & Yoga',         '2023-06-10', 'Inactive');

-- 5. Seed Subscriptions
-- Member 1 (Alex): 1 expired legacy sub + 1 active renewed Quarterly sub
-- Member 2 (Nadia): Active Annual VIP sub
-- Member 3 (Daniel): Active Monthly Standard sub expiring within 7 days (2026-12-15)
-- Member 4 (Lina): Cancelled Monthly Standard sub (for refund test)
-- Member 5 (Marcus): Expired Monthly Standard sub
INSERT INTO subscriptions (member_id, plan_id, start_date, end_date, price_snapshot, status, created_by) VALUES
(1, 4, '2026-09-01', '2026-10-01',  35.00, 'Expired',   2),
(1, 2, '2026-10-02', '2026-12-31', 120.00, 'Active',    2),
(2, 3, '2026-10-15', '2027-10-15', 420.00, 'Active',    1),
(3, 1, '2026-11-15', '2026-12-15',  45.00, 'Active',    2),
(4, 1, '2026-12-01', '2026-12-31',  45.00, 'Cancelled', 2),
(5, 1, '2026-05-01', '2026-05-31',  45.00, 'Expired',   1);

-- 6. Seed Payments
INSERT INTO payments (subscription_id, amount, payment_date, payment_method, payment_status, reference_number, recorded_by, notes) VALUES
(1,  35.00, '2026-09-01 09:15:00', 'Cash',          'Completed', NULL,          2, 'Initial promo signup'),
(2, 120.00, '2026-10-02 10:30:00', 'Card',          'Completed', 'CARD-88412',  2, 'Renewed to Quarterly Plus'),
(3, 420.00, '2026-10-15 14:05:00', 'Bank Transfer', 'Completed', 'TRX-20261015',1, 'Annual VIP full payment'),
(4,  45.00, '2026-11-15 16:40:00', 'Card',          'Completed', 'CARD-90211',  2, 'Monthly Standard'),
(5,  45.00, '2026-12-01 11:00:00', 'Cash',          'Refunded',  NULL,          1, 'Member relocated; refunded within 48h'),
(6,  45.00, '2026-05-01 08:50:00', 'Cash',          'Completed', NULL,          1, 'Initial monthly signup');

-- 7. Seed Trainer Assignments
-- Alex switched from Liam (Ended) to David (Active)
-- Nadia is actively assigned to Sofia
-- Daniel is actively assigned to David
INSERT INTO trainer_assignments (member_id, trainer_id, start_date, end_date, status, notes) VALUES
(1, 3, '2026-09-05', '2026-10-01', 'Ended',  'Completed initial mobility phase'),
(1, 1, '2026-10-05', NULL,         'Active', 'Transitioned to strength program'),
(2, 2, '2026-10-20', NULL,         'Active', 'Marathon cardio prep'),
(3, 1, '2026-11-18', NULL,         'Active', 'Beginner hypertrophy plan');
```

---

## 7. Quick Dialect Adaptation Notes

- **PostgreSQL:** Replace `INT UNSIGNED AUTO_INCREMENT` with `SERIAL` or `INT GENERATED ALWAYS AS IDENTITY`; replace `ENUM(...)` with `VARCHAR(20) CHECK (col IN (...))` or custom `CREATE TYPE`; replace `ON UPDATE CURRENT_TIMESTAMP` with a trigger or app-layer timestamp update; enforce **BR-01/BR-06** with native partial unique indexes (`CREATE UNIQUE INDEX uq_active_sub ON subscriptions(member_id) WHERE status = 'Active';`).
- **SQLite:** Replace `INT UNSIGNED AUTO_INCREMENT` with `INTEGER PRIMARY KEY AUTOINCREMENT`, replace `ENUM` with `TEXT CHECK (col IN (...))`, and run `PRAGMA foreign_keys = ON;` on every connection.
