import assert from 'node:assert/strict';
import { initDatabase, getDb, withTransaction, closeDb } from './connection.js';

const EXPECTED_TABLES = [
  'users',
  'members',
  'membership_plans',
  'subscriptions',
  'payments',
  'trainers',
  'trainer_assignments',
  'gym_settings',
];

function expectFailure(label, fn) {
  let failed = false;
  try {
    fn();
  } catch (err) {
    failed = true;
    console.log(`  [PASS] ${label} -> rejected as expected (${err.message})`);
  }
  assert.equal(failed, true, `Expected failure did not happen: ${label}`);
}

async function runVerification() {
  await initDatabase();
  const db = getDb();

  console.log('1. Checking PRAGMA foreign_keys...');
  const fk = db.prepare('PRAGMA foreign_keys;').get();
  assert.equal(fk.foreign_keys, 1, 'PRAGMA foreign_keys must be ON (1)');
  console.log('  [PASS] PRAGMA foreign_keys = 1');

  console.log('2. Checking all 8 tables exist and inspecting row counts...');
  const existingTables = db
    .prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`
    )
    .all()
    .map((r) => r.name);

  for (const table of EXPECTED_TABLES) {
    assert.ok(existingTables.includes(table), `Missing table: ${table}`);
    const countRow = db.prepare(`SELECT COUNT(*) AS cnt FROM ${table}`).get();
    console.log(`  [PASS] Table '${table}' exists (${countRow.cnt} rows)`);
  }

  console.log('3. Checking Foreign Key & ON DELETE RESTRICT enforcement...');
  expectFailure('Insert subscription with non-existent member_id', () => {
    db.prepare(
      `INSERT INTO subscriptions (member_id, plan_id, start_date, end_date, price_snapshot, status, created_by)
       VALUES (999999, 1, '2026-12-01', '2026-12-31', 45.00, 'Active', 1)`
    ).run();
  });

  expectFailure('Hard-delete member with linked subscriptions (ON DELETE RESTRICT)', () => {
    db.prepare('DELETE FROM members WHERE member_id = 1').run();
  });

  expectFailure('Hard-delete plan with linked subscriptions (ON DELETE RESTRICT)', () => {
    db.prepare('DELETE FROM membership_plans WHERE plan_id = 1').run();
  });

  console.log('4. Checking CHECK constraints...');
  expectFailure('Negative/zero payment amount', () => {
    db.prepare(
      `INSERT INTO payments (subscription_id, amount, payment_method, recorded_by)
       VALUES (1, 0, 'Cash', 1)`
    ).run();
  });

  expectFailure('Subscription end_date <= start_date', () => {
    db.prepare(
      `INSERT INTO subscriptions (member_id, plan_id, start_date, end_date, price_snapshot, status, created_by)
       VALUES (4, 1, '2026-12-10', '2026-12-10', 45.00, 'Active', 1)`
    ).run();
  });

  expectFailure('Invalid plan duration_days (< 1)', () => {
    db.prepare(
      `INSERT INTO membership_plans (plan_name, duration_days, price)
       VALUES ('Broken Plan', 0, 10.00)`
    ).run();
  });

  expectFailure('Second singleton row in gym_settings', () => {
    db.prepare(
      `INSERT INTO gym_settings (setting_id, gym_name) VALUES (2, 'Duplicate Gym')`
    ).run();
  });

  console.log('5. Checking Partial Unique Indexes (BR-01 & BR-06)...');
  expectFailure('BR-01: Second Active subscription for member 1', () => {
    db.prepare(
      `INSERT INTO subscriptions (member_id, plan_id, start_date, end_date, price_snapshot, status, created_by)
       VALUES (1, 1, '2026-12-11', '2027-01-10', 45.00, 'Active', 1)`
    ).run();
  });

  expectFailure('BR-06: Second Active trainer assignment for member 1', () => {
    db.prepare(
      `INSERT INTO trainer_assignments (member_id, trainer_id, start_date, status)
       VALUES (1, 2, '2026-12-11', 'Active')`
    ).run();
  });

  console.log('6. Checking Transaction Rollback integrity...');
  const beforeCount = db.prepare('SELECT COUNT(*) AS cnt FROM members').get().cnt;
  try {
    withTransaction((txDb) => {
      txDb
        .prepare(
          `INSERT INTO members (full_name, phone, emergency_contact, join_date)
           VALUES ('Rollback Test', '+1-555-9999', 'Test Contact', '2026-12-11')`
        )
        .run();
      throw new Error('Intentional rollback trigger');
    });
  } catch {
    // Expected
  }
  const afterCount = db.prepare('SELECT COUNT(*) AS cnt FROM members').get().cnt;
  assert.equal(afterCount, beforeCount, 'Transaction rollback failed');
  console.log('  [PASS] Transaction rolled back cleanly');

  console.log('\nALL PHASE 1 DATABASE INTEGRITY CHECKS PASSED!');
}

try {
  await runVerification();
} finally {
  await closeDb();
}
