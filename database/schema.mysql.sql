-- ============================================================
-- Gym Management System (MIS) — Reference MySQL 8.0+ DDL
-- Maintained for academic reference only; active runtime DB is SQLite 3.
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

-- 8. GYM SETTINGS (Single-row configuration table for Module 8)
CREATE TABLE gym_settings (
    setting_id           TINYINT UNSIGNED PRIMARY KEY,
    gym_name             VARCHAR(100) NOT NULL DEFAULT 'IronCore Fitness',
    gym_phone            VARCHAR(30)  NULL,
    gym_address          VARCHAR(255) NULL,
    currency_symbol      VARCHAR(10)  NOT NULL DEFAULT '$',
    expiry_warning_days  INT UNSIGNED NOT NULL DEFAULT 7,
    updated_at           TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT chk_settings_singleton CHECK (setting_id = 1),
    CONSTRAINT chk_settings_warning_days CHECK (expiry_warning_days >= 1 AND expiry_warning_days <= 90)
) ENGINE=InnoDB;
