-- ============================================================
-- Gym Management System (MIS) — Development & Testing Seed Data
-- Note: For live authentication with real bcrypt hashes, run:
--   npm run db:seed
-- ============================================================

PRAGMA foreign_keys = ON;

-- 0. Gym Settings (singleton row)
INSERT OR IGNORE INTO gym_settings (setting_id, gym_name, gym_phone, gym_address, currency_symbol, expiry_warning_days) VALUES
(1, 'IronCore Fitness', '+1-555-0100', '250 Athletic Blvd, Suite 100', '$', 7);

-- 1. Membership Plans (includes 1 retired plan to test soft-delete behavior)
INSERT OR IGNORE INTO membership_plans (plan_id, plan_name, description, duration_days, price, is_active) VALUES
(1, 'Monthly Standard',    'Full gym floor and cardio access for 30 days.',         30,  45.00, 1),
(2, 'Quarterly Plus',      'Full gym access + group fitness classes for 90 days.',  90, 120.00, 1),
(3, 'Annual VIP',          '365-day all-access pass + locker + sauna access.',     365, 420.00, 1),
(4, 'Legacy 30-Day Promo', 'Discontinued promotional monthly rate.',                30,  35.00, 0);

-- 2. Members
INSERT OR IGNORE INTO members (member_id, full_name, gender, date_of_birth, phone, email, address, emergency_contact, join_date, status) VALUES
(1, 'Alex Rivera',   'Male',   '1995-04-12', '+1-555-0101', 'alex.rivera@example.com',   '12 Oak St',    'Maria Rivera +1-555-0191',  '2026-09-01', 'Active'),
(2, 'Nadia Hassan',  'Female', '1998-08-23', '+1-555-0102', 'nadia.hassan@example.com',  '45 Pine Ave',  'Tariq Hassan +1-555-0192',  '2026-10-15', 'Active'),
(3, 'Daniel Brooks', 'Male',   '1990-01-30', '+1-555-0103', 'daniel.brooks@example.com', '88 Maple Rd',  'Claire Brooks +1-555-0193', '2026-11-15', 'Active'),
(4, 'Lina Chen',     'Female', '2000-06-11', '+1-555-0104', 'lina.chen@example.com',     '7 Cedar Ln',   'Wei Chen +1-555-0194',      '2026-08-10', 'Active'),
(5, 'Marcus Cole',   'Male',   '1987-11-05', '+1-555-0105', NULL,                        '101 Birch Ct', 'Elena Cole +1-555-0195',    '2026-05-01', 'Inactive');

-- 3. Trainers
INSERT OR IGNORE INTO trainers (trainer_id, full_name, phone, email, specialization, hire_date, status) VALUES
(1, 'Coach David Vance', '+1-555-0201', 'david.vance@gym.com', 'Strength & Conditioning', '2024-03-01', 'Active'),
(2, 'Coach Sofia Rossi', '+1-555-0202', 'sofia.rossi@gym.com', 'HIIT & Cardio',           '2025-01-15', 'Active'),
(3, 'Coach Liam Grant',  '+1-555-0203', 'liam.grant@gym.com',  'Mobility & Yoga',         '2023-06-10', 'Inactive');

-- 4. Subscriptions (assumes users 1 & 2 exist)
INSERT OR IGNORE INTO subscriptions (subscription_id, member_id, plan_id, start_date, end_date, price_snapshot, status, created_by) VALUES
(1, 1, 4, '2026-09-01', '2026-10-01',  35.00, 'Expired',   2),
(2, 1, 2, '2026-10-02', '2026-12-31', 120.00, 'Active',    2),
(3, 2, 3, '2026-10-15', '2027-10-15', 420.00, 'Active',    1),
(4, 3, 1, '2026-11-15', '2026-12-15',  45.00, 'Active',    2),
(5, 4, 1, '2026-12-01', '2026-12-31',  45.00, 'Cancelled', 2),
(6, 5, 1, '2026-05-01', '2026-05-31',  45.00, 'Expired',   1);

-- 5. Payments
INSERT OR IGNORE INTO payments (payment_id, subscription_id, amount, payment_date, payment_method, payment_status, reference_number, recorded_by, notes) VALUES
(1, 1,  35.00, '2026-09-01 09:15:00', 'Cash',          'Completed', NULL,           2, 'Initial promo signup'),
(2, 2, 120.00, '2026-10-02 10:30:00', 'Card',          'Completed', 'CARD-88412',   2, 'Renewed to Quarterly Plus'),
(3, 3, 420.00, '2026-10-15 14:05:00', 'Bank Transfer', 'Completed', 'TRX-20261015', 1, 'Annual VIP full payment'),
(4, 4,  45.00, '2026-11-15 16:40:00', 'Card',          'Completed', 'CARD-90211',   2, 'Monthly Standard'),
(5, 5,  45.00, '2026-12-01 11:00:00', 'Cash',          'Refunded',  NULL,           1, 'Member relocated; refunded within 48h'),
(6, 6,  45.00, '2026-05-01 08:50:00', 'Cash',          'Completed', NULL,           1, 'Initial monthly signup');

-- 6. Trainer Assignments
INSERT OR IGNORE INTO trainer_assignments (assignment_id, member_id, trainer_id, start_date, end_date, status, notes) VALUES
(1, 1, 3, '2026-09-05', '2026-10-01', 'Ended',  'Completed initial mobility phase'),
(2, 1, 1, '2026-10-05', NULL,         'Active', 'Transitioned to strength program'),
(3, 2, 2, '2026-10-20', NULL,         'Active', 'Marathon cardio prep'),
(4, 3, 1, '2026-11-18', NULL,         'Active', 'Beginner hypertrophy plan');
