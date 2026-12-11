-- ============================================================
-- Gym Management System (MIS) — PostgreSQL (Neon) Schema
-- Enforces 3NF, Foreign Keys, CHECK constraints, Soft Deletes,
-- and Partial Unique Indexes for BR-01 & BR-06.
-- ============================================================

-- 1. USERS (System Staff)
CREATE TABLE IF NOT EXISTS users (
    user_id        SERIAL PRIMARY KEY,
    full_name      TEXT        NOT NULL CHECK (length(trim(full_name)) >= 2),
    username       TEXT        NOT NULL UNIQUE CHECK (length(trim(username)) >= 3),
    password_hash  TEXT        NOT NULL,
    role           TEXT        NOT NULL DEFAULT 'Staff' CHECK (role IN ('Admin', 'Staff')),
    is_active      SMALLINT    NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at     TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at     TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2. MEMBERS
CREATE TABLE IF NOT EXISTS members (
    member_id          SERIAL PRIMARY KEY,
    full_name          TEXT        NOT NULL CHECK (length(trim(full_name)) >= 2),
    gender             TEXT        NULL CHECK (gender IS NULL OR gender IN ('Male', 'Female', 'Other')),
    date_of_birth      TEXT        NULL,
    phone              TEXT        NOT NULL UNIQUE,
    email              TEXT        NULL UNIQUE,
    address            TEXT        NULL,
    emergency_contact  TEXT        NOT NULL CHECK (length(trim(emergency_contact)) >= 2),
    join_date          TEXT        NOT NULL DEFAULT to_char(CURRENT_DATE, 'YYYY-MM-DD'),
    status             TEXT        NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
    created_at         TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_members_status ON members(status);
CREATE INDEX IF NOT EXISTS idx_members_full_name ON members(full_name);

-- 3. MEMBERSHIP PLANS
CREATE TABLE IF NOT EXISTS membership_plans (
    plan_id        SERIAL PRIMARY KEY,
    plan_name      TEXT           NOT NULL UNIQUE CHECK (length(trim(plan_name)) >= 2),
    description    TEXT           NULL,
    duration_days  INTEGER        NOT NULL CHECK (duration_days >= 1),
    price          NUMERIC(10, 2) NOT NULL CHECK (price >= 0.00),
    is_active      SMALLINT       NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at     TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at     TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_plans_is_active ON membership_plans(is_active);

-- 4. SUBSCRIPTIONS
CREATE TABLE IF NOT EXISTS subscriptions (
    subscription_id  SERIAL PRIMARY KEY,
    member_id        INTEGER        NOT NULL REFERENCES members(member_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    plan_id          INTEGER        NOT NULL REFERENCES membership_plans(plan_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    start_date       TEXT           NOT NULL,
    end_date         TEXT           NOT NULL,
    price_snapshot   NUMERIC(10, 2) NOT NULL CHECK (price_snapshot >= 0.00),
    status           TEXT           NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Expired', 'Cancelled')),
    created_by       INTEGER        NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    created_at       TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at       TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CHECK (end_date > start_date)
);

-- BR-01: At most one Active subscription per member
CREATE UNIQUE INDEX IF NOT EXISTS uq_one_active_subscription_per_member
    ON subscriptions(member_id)
    WHERE status = 'Active';

CREATE INDEX IF NOT EXISTS idx_subscriptions_member_status ON subscriptions(member_id, status);
CREATE INDEX IF NOT EXISTS idx_subscriptions_status_end_date ON subscriptions(status, end_date);
CREATE INDEX IF NOT EXISTS idx_subscriptions_plan ON subscriptions(plan_id);

-- 5. PAYMENTS
CREATE TABLE IF NOT EXISTS payments (
    payment_id        SERIAL PRIMARY KEY,
    subscription_id   INTEGER        NOT NULL REFERENCES subscriptions(subscription_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    amount            NUMERIC(10, 2) NOT NULL CHECK (amount > 0.00),
    payment_date      TEXT           NOT NULL DEFAULT to_char(CURRENT_TIMESTAMP, 'YYYY-MM-DD HH24:MI:SS'),
    payment_method    TEXT           NOT NULL CHECK (payment_method IN ('Cash', 'Card', 'Bank Transfer')),
    payment_status    TEXT           NOT NULL DEFAULT 'Completed' CHECK (payment_status IN ('Completed', 'Refunded', 'Voided')),
    reference_number  TEXT           NULL,
    recorded_by       INTEGER        NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    notes             TEXT           NULL,
    created_at        TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_payments_subscription ON payments(subscription_id);
CREATE INDEX IF NOT EXISTS idx_payments_status_date ON payments(payment_status, payment_date);

-- 6. TRAINERS
CREATE TABLE IF NOT EXISTS trainers (
    trainer_id      SERIAL PRIMARY KEY,
    full_name       TEXT        NOT NULL CHECK (length(trim(full_name)) >= 2),
    phone           TEXT        NOT NULL UNIQUE,
    email           TEXT        NULL UNIQUE,
    specialization  TEXT        NOT NULL CHECK (length(trim(specialization)) >= 2),
    hire_date       TEXT        NOT NULL DEFAULT to_char(CURRENT_DATE, 'YYYY-MM-DD'),
    status          TEXT        NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
    created_at      TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_trainers_status ON trainers(status);

-- 7. TRAINER ASSIGNMENTS
CREATE TABLE IF NOT EXISTS trainer_assignments (
    assignment_id  SERIAL PRIMARY KEY,
    member_id      INTEGER     NOT NULL REFERENCES members(member_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    trainer_id     INTEGER     NOT NULL REFERENCES trainers(trainer_id) ON DELETE RESTRICT ON UPDATE CASCADE,
    start_date     TEXT        NOT NULL,
    end_date       TEXT        NULL,
    status         TEXT        NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Ended')),
    notes          TEXT        NULL,
    created_at     TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at     TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CHECK (end_date IS NULL OR end_date >= start_date)
);

-- BR-06: At most one Active trainer assignment per member
CREATE UNIQUE INDEX IF NOT EXISTS uq_one_active_trainer_per_member
    ON trainer_assignments(member_id)
    WHERE status = 'Active';

CREATE INDEX IF NOT EXISTS idx_assignments_trainer_status ON trainer_assignments(trainer_id, status);
CREATE INDEX IF NOT EXISTS idx_assignments_member_status ON trainer_assignments(member_id, status);

-- 8. GYM SETTINGS (Single-row configuration table for Module 8)
CREATE TABLE IF NOT EXISTS gym_settings (
    setting_id           INTEGER PRIMARY KEY CHECK (setting_id = 1),
    gym_name             TEXT        NOT NULL DEFAULT 'IronCore Fitness' CHECK (length(trim(gym_name)) >= 2),
    gym_phone            TEXT        NULL,
    gym_address          TEXT        NULL,
    currency_symbol      TEXT        NOT NULL DEFAULT '$' CHECK (length(trim(currency_symbol)) >= 1),
    expiry_warning_days  INTEGER     NOT NULL DEFAULT 7 CHECK (expiry_warning_days >= 1 AND expiry_warning_days <= 90),
    updated_at           TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP
);
