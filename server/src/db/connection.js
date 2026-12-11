import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { Pool } from '@neondatabase/serverless';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const PROJECT_ROOT = path.resolve(__dirname, '../../..');
export const DATABASE_DIR = path.join(PROJECT_ROOT, 'database');
export const SCHEMA_PATH = path.join(DATABASE_DIR, 'schema.sqlite.sql');
export const PG_SCHEMA_PATH = path.join(DATABASE_DIR, 'schema.postgres.sql');
export const SEED_SQL_PATH = path.join(DATABASE_DIR, 'seed.sqlite.sql');
export const DEFAULT_DB_PATH = path.join(DATABASE_DIR, 'gym_mis.sqlite');

let sqliteInstance = null;
let pgPool = null;
let initPromise = null;

export function getPostgresUrl() {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
}

export function isPostgres() {
  return Boolean(getPostgresUrl());
}

export function getDbPath() {
  if (process.env.DB_PATH) {
    return path.resolve(__dirname, '../..', process.env.DB_PATH);
  }
  if (process.env.VERCEL) {
    return '/tmp/gym_mis.sqlite';
  }
  return DEFAULT_DB_PATH;
}

// Convert SQLite `?` positional placeholders to PostgreSQL `$1, $2, ...`
function toPgParams(sql) {
  let idx = 0;
  return sql.replace(/\?/g, () => `$${++idx}`);
}

// Normalize numeric strings returned by Postgres COUNT/NUMERIC columns
function normalizeRow(row) {
  if (!row || typeof row !== 'object') return row;
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    if (
      typeof v === 'string' &&
      /^-?\d+(\.\d+)?$/.test(v) &&
      (k.endsWith('_count') ||
        k.endsWith('_total') ||
        k.endsWith('_amount') ||
        k.endsWith('_revenue') ||
        k.endsWith('_clients') ||
        k.endsWith('_subscriptions') ||
        k.endsWith('_subscribers') ||
        k.endsWith('_assignments') ||
        k === 'cnt' ||
        k === 'total' ||
        k === 'price' ||
        k === 'price_snapshot' ||
        k === 'amount' ||
        k === 'revenue' ||
        k === 'active' ||
        k === 'expired' ||
        k === 'cancelled' ||
        k === 'expiring_soon' ||
        k === 'days_remaining')
    ) {
      out[k] = Number(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

export function getDb() {
  if (isPostgres()) {
    throw new Error('getDb() is SQLite-only. Use async dbGet/dbAll/dbRun/dbInsert.');
  }
  if (sqliteInstance) return sqliteInstance;

  // Lazy load node:sqlite only when running in SQLite mode
  const dbPath = getDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  // Dynamic require via createRequire keeps ESM clean on runtimes without node:sqlite
  if (!sqliteInstance) {
    throw new Error('SQLite not initialized. Call initDatabase() first.');
  }
  return sqliteInstance;
}

async function ensureSqlite() {
  if (sqliteInstance) return sqliteInstance;
  const { DatabaseSync } = await import('node:sqlite');
  const dbPath = getDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  const fkRow = db.prepare('PRAGMA foreign_keys;').get();
  if (!fkRow || fkRow.foreign_keys !== 1) {
    throw new Error('Failed to enable SQLite foreign key constraints.');
  }

  sqliteInstance = db;
  return sqliteInstance;
}

function getPgPool() {
  if (pgPool) return pgPool;
  const url = getPostgresUrl();
  if (!url) {
    throw new Error('DATABASE_URL / POSTGRES_URL is not configured.');
  }
  pgPool = new Pool({ connectionString: url });
  return pgPool;
}

function makeSqliteRunner(db) {
  return {
    async get(sql, params = []) {
      return db.prepare(sql).get(...params) || null;
    },
    async all(sql, params = []) {
      return db.prepare(sql).all(...params);
    },
    async run(sql, params = []) {
      const res = db.prepare(sql).run(...params);
      return {
        changes: Number(res.changes ?? 0),
        lastInsertRowid: Number(res.lastInsertRowid ?? 0),
      };
    },
    async insert(sql, params = []) {
      const res = db.prepare(sql).run(...params);
      return Number(res.lastInsertRowid);
    },
  };
}

function makePgRunner(client) {
  return {
    async get(sql, params = []) {
      const res = await client.query(toPgParams(sql), params);
      return res.rows[0] ? normalizeRow(res.rows[0]) : null;
    },
    async all(sql, params = []) {
      const res = await client.query(toPgParams(sql), params);
      return res.rows.map(normalizeRow);
    },
    async run(sql, params = []) {
      const res = await client.query(toPgParams(sql), params);
      return {
        changes: Number(res.rowCount ?? 0),
        lastInsertRowid: 0,
      };
    },
    async insert(sql, params = [], pkColumn = 'id') {
      const pgSql = `${toPgParams(sql)} RETURNING ${pkColumn}`;
      const res = await client.query(pgSql, params);
      return Number(res.rows[0][pkColumn]);
    },
  };
}

export async function dbGet(sql, params = []) {
  if (isPostgres()) {
    return makePgRunner(getPgPool()).get(sql, params);
  }
  const db = await ensureSqlite();
  return makeSqliteRunner(db).get(sql, params);
}

export async function dbAll(sql, params = []) {
  if (isPostgres()) {
    return makePgRunner(getPgPool()).all(sql, params);
  }
  const db = await ensureSqlite();
  return makeSqliteRunner(db).all(sql, params);
}

export async function dbRun(sql, params = []) {
  if (isPostgres()) {
    return makePgRunner(getPgPool()).run(sql, params);
  }
  const db = await ensureSqlite();
  return makeSqliteRunner(db).run(sql, params);
}

export async function dbInsert(sql, params = [], pkColumn = 'id') {
  if (isPostgres()) {
    return makePgRunner(getPgPool()).insert(sql, params, pkColumn);
  }
  const db = await ensureSqlite();
  return makeSqliteRunner(db).insert(sql, params, pkColumn);
}

export async function withTransactionAsync(fn) {
  if (isPostgres()) {
    const client = await getPgPool().connect();
    try {
      await client.query('BEGIN');
      const result = await fn(makePgRunner(client));
      await client.query('COMMIT');
      return result;
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Ignore rollback error
      }
      throw err;
    } finally {
      client.release();
    }
  }

  const db = await ensureSqlite();
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = await fn(makeSqliteRunner(db));
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // Ignore rollback error
    }
    throw err;
  }
}

// Synchronous helper kept for Phase 1 SQLite scripts (verify.js / seed.js)
export function withTransaction(fn) {
  if (isPostgres()) {
    throw new Error('Use withTransactionAsync() in Postgres mode.');
  }
  const db = getDb();
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn(db);
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // Ignore
    }
    throw err;
  }
}

async function seedPostgresIfEmpty(pool) {
  const { rows } = await pool.query('SELECT COUNT(*)::int AS cnt FROM users');
  if (rows[0].cnt > 0) return;

  const adminHash = bcrypt.hashSync('Admin123!', 10);
  const staffHash = bcrypt.hashSync('Staff123!', 10);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await client.query(
      `INSERT INTO gym_settings (setting_id, gym_name, gym_phone, gym_address, currency_symbol, expiry_warning_days)
       VALUES (1, 'IronCore Fitness', '+1-555-0100', '250 Athletic Blvd, Suite 100', '$', 7)
       ON CONFLICT (setting_id) DO NOTHING`
    );

    const u1 = (
      await client.query(
        `INSERT INTO users (full_name, username, password_hash, role, is_active)
         VALUES ('Sarah Jenkins', 'admin_sarah', $1, 'Admin', 1) RETURNING user_id`,
        [adminHash]
      )
    ).rows[0].user_id;

    const u2 = (
      await client.query(
        `INSERT INTO users (full_name, username, password_hash, role, is_active)
         VALUES ('Omar Khalid', 'staff_omar', $1, 'Staff', 1) RETURNING user_id`,
        [staffHash]
      )
    ).rows[0].user_id;

    await client.query(
      `INSERT INTO users (full_name, username, password_hash, role, is_active)
       VALUES ('Maya Patel', 'staff_maya', $1, 'Staff', 0)`,
      [staffHash]
    );

    const p1 = (
      await client.query(
        `INSERT INTO membership_plans (plan_name, description, duration_days, price, is_active)
         VALUES ('Monthly Standard', 'Full gym floor and cardio access for 30 days.', 30, 45.00, 1) RETURNING plan_id`
      )
    ).rows[0].plan_id;
    const p2 = (
      await client.query(
        `INSERT INTO membership_plans (plan_name, description, duration_days, price, is_active)
         VALUES ('Quarterly Plus', 'Full gym access + group fitness classes for 90 days.', 90, 120.00, 1) RETURNING plan_id`
      )
    ).rows[0].plan_id;
    const p3 = (
      await client.query(
        `INSERT INTO membership_plans (plan_name, description, duration_days, price, is_active)
         VALUES ('Annual VIP', '365-day all-access pass + locker + sauna access.', 365, 420.00, 1) RETURNING plan_id`
      )
    ).rows[0].plan_id;
    const p4 = (
      await client.query(
        `INSERT INTO membership_plans (plan_name, description, duration_days, price, is_active)
         VALUES ('Legacy 30-Day Promo', 'Discontinued promotional monthly rate.', 30, 35.00, 0) RETURNING plan_id`
      )
    ).rows[0].plan_id;

    const m1 = (
      await client.query(
        `INSERT INTO members (full_name, gender, date_of_birth, phone, email, address, emergency_contact, join_date, status)
         VALUES ('Alex Rivera', 'Male', '1995-04-12', '+1-555-0101', 'alex.rivera@example.com', '12 Oak St', 'Maria Rivera +1-555-0191', '2026-09-01', 'Active') RETURNING member_id`
      )
    ).rows[0].member_id;
    const m2 = (
      await client.query(
        `INSERT INTO members (full_name, gender, date_of_birth, phone, email, address, emergency_contact, join_date, status)
         VALUES ('Nadia Hassan', 'Female', '1998-08-23', '+1-555-0102', 'nadia.hassan@example.com', '45 Pine Ave', 'Tariq Hassan +1-555-0192', '2026-10-15', 'Active') RETURNING member_id`
      )
    ).rows[0].member_id;
    const m3 = (
      await client.query(
        `INSERT INTO members (full_name, gender, date_of_birth, phone, email, address, emergency_contact, join_date, status)
         VALUES ('Daniel Brooks', 'Male', '1990-01-30', '+1-555-0103', 'daniel.brooks@example.com', '88 Maple Rd', 'Claire Brooks +1-555-0193', '2026-11-15', 'Active') RETURNING member_id`
      )
    ).rows[0].member_id;
    const m4 = (
      await client.query(
        `INSERT INTO members (full_name, gender, date_of_birth, phone, email, address, emergency_contact, join_date, status)
         VALUES ('Lina Chen', 'Female', '2000-06-11', '+1-555-0104', 'lina.chen@example.com', '7 Cedar Ln', 'Wei Chen +1-555-0194', '2026-08-10', 'Active') RETURNING member_id`
      )
    ).rows[0].member_id;
    const m5 = (
      await client.query(
        `INSERT INTO members (full_name, gender, date_of_birth, phone, email, address, emergency_contact, join_date, status)
         VALUES ('Marcus Cole', 'Male', '1987-11-05', '+1-555-0105', NULL, '101 Birch Ct', 'Elena Cole +1-555-0195', '2026-05-01', 'Inactive') RETURNING member_id`
      )
    ).rows[0].member_id;

    const t1 = (
      await client.query(
        `INSERT INTO trainers (full_name, phone, email, specialization, hire_date, status)
         VALUES ('Coach David Vance', '+1-555-0201', 'david.vance@gym.com', 'Strength & Conditioning', '2024-03-01', 'Active') RETURNING trainer_id`
      )
    ).rows[0].trainer_id;
    const t2 = (
      await client.query(
        `INSERT INTO trainers (full_name, phone, email, specialization, hire_date, status)
         VALUES ('Coach Sofia Rossi', '+1-555-0202', 'sofia.rossi@gym.com', 'HIIT & Cardio', '2025-01-15', 'Active') RETURNING trainer_id`
      )
    ).rows[0].trainer_id;
    const t3 = (
      await client.query(
        `INSERT INTO trainers (full_name, phone, email, specialization, hire_date, status)
         VALUES ('Coach Liam Grant', '+1-555-0203', 'liam.grant@gym.com', 'Mobility & Yoga', '2023-06-10', 'Inactive') RETURNING trainer_id`
      )
    ).rows[0].trainer_id;

    const s1 = (
      await client.query(
        `INSERT INTO subscriptions (member_id, plan_id, start_date, end_date, price_snapshot, status, created_by)
         VALUES ($1, $2, '2026-09-01', '2026-10-01', 35.00, 'Expired', $3) RETURNING subscription_id`,
        [m1, p4, u2]
      )
    ).rows[0].subscription_id;
    const s2 = (
      await client.query(
        `INSERT INTO subscriptions (member_id, plan_id, start_date, end_date, price_snapshot, status, created_by)
         VALUES ($1, $2, '2026-10-02', '2026-12-31', 120.00, 'Active', $3) RETURNING subscription_id`,
        [m1, p2, u2]
      )
    ).rows[0].subscription_id;
    const s3 = (
      await client.query(
        `INSERT INTO subscriptions (member_id, plan_id, start_date, end_date, price_snapshot, status, created_by)
         VALUES ($1, $2, '2026-10-15', '2027-10-15', 420.00, 'Active', $3) RETURNING subscription_id`,
        [m2, p3, u1]
      )
    ).rows[0].subscription_id;
    const s4 = (
      await client.query(
        `INSERT INTO subscriptions (member_id, plan_id, start_date, end_date, price_snapshot, status, created_by)
         VALUES ($1, $2, '2026-11-15', '2026-12-15', 45.00, 'Active', $3) RETURNING subscription_id`,
        [m3, p1, u2]
      )
    ).rows[0].subscription_id;
    const s5 = (
      await client.query(
        `INSERT INTO subscriptions (member_id, plan_id, start_date, end_date, price_snapshot, status, created_by)
         VALUES ($1, $2, '2026-12-01', '2026-12-31', 45.00, 'Cancelled', $3) RETURNING subscription_id`,
        [m4, p1, u2]
      )
    ).rows[0].subscription_id;
    const s6 = (
      await client.query(
        `INSERT INTO subscriptions (member_id, plan_id, start_date, end_date, price_snapshot, status, created_by)
         VALUES ($1, $2, '2026-05-01', '2026-05-31', 45.00, 'Expired', $3) RETURNING subscription_id`,
        [m5, p1, u1]
      )
    ).rows[0].subscription_id;

    await client.query(
      `INSERT INTO payments (subscription_id, amount, payment_date, payment_method, payment_status, reference_number, recorded_by, notes) VALUES
       ($1,  35.00, '2026-09-01 09:15:00', 'Cash',          'Completed', NULL,           $7, 'Initial promo signup'),
       ($2, 120.00, '2026-10-02 10:30:00', 'Card',          'Completed', 'CARD-88412',   $7, 'Renewed to Quarterly Plus'),
       ($3, 420.00, '2026-10-15 14:05:00', 'Bank Transfer', 'Completed', 'TRX-20261015', $8, 'Annual VIP full payment'),
       ($4,  45.00, '2026-11-15 16:40:00', 'Card',          'Completed', 'CARD-90211',   $7, 'Monthly Standard'),
       ($5,  45.00, '2026-12-01 11:00:00', 'Cash',          'Refunded',  NULL,           $8, 'Member relocated; refunded within 48h'),
       ($6,  45.00, '2026-05-01 08:50:00', 'Cash',          'Completed', NULL,           $8, 'Initial monthly signup')`,
      [s1, s2, s3, s4, s5, s6, u2, u1]
    );

    await client.query(
      `INSERT INTO trainer_assignments (member_id, trainer_id, start_date, end_date, status, notes) VALUES
       ($1, $4, '2026-09-05', '2026-10-01', 'Ended',  'Completed initial mobility phase'),
       ($1, $5, '2026-10-05', NULL,         'Active', 'Transitioned to strength program'),
       ($2, $6, '2026-10-20', NULL,         'Active', 'Marathon cardio prep'),
       ($3, $5, '2026-11-18', NULL,         'Active', 'Beginner hypertrophy plan')`,
      [m1, m2, m3, t3, t1, t2]
    );

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function initDatabase() {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    if (isPostgres()) {
      const pool = getPgPool();
      const schemaSql = fs.readFileSync(PG_SCHEMA_PATH, 'utf8');
      await pool.query(schemaSql);
      await pool.query(
        `INSERT INTO gym_settings (setting_id, gym_name, gym_phone, gym_address, currency_symbol, expiry_warning_days)
         VALUES (1, 'IronCore Fitness', '+1-555-0100', '250 Athletic Blvd, Suite 100', '$', 7)
         ON CONFLICT (setting_id) DO NOTHING`
      );
      await seedPostgresIfEmpty(pool);
      return pool;
    }

    const db = await ensureSqlite();
    const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
    db.exec(schemaSql);
    db.prepare(
      `INSERT OR IGNORE INTO gym_settings (setting_id, gym_name, gym_phone, gym_address, currency_symbol, expiry_warning_days)
       VALUES (1, 'IronCore Fitness', '+1-555-0100', '250 Athletic Blvd, Suite 100', '$', 7)`
    ).run();

    // Auto-seed demo data on ephemeral Vercel /tmp fallback until Neon Postgres is connected
    if (process.env.VERCEL) {
      const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM users').get();
      if (countRow.cnt === 0) {
        const adminHash = bcrypt.hashSync('Admin123!', 10);
        const staffHash = bcrypt.hashSync('Staff123!', 10);
        const seedSql = fs.readFileSync(SEED_SQL_PATH, 'utf8');
        const insertUser = db.prepare(
          `INSERT OR IGNORE INTO users (user_id, full_name, username, password_hash, role, is_active)
           VALUES (?, ?, ?, ?, ?, ?)`
        );
        insertUser.run(1, 'Sarah Jenkins', 'admin_sarah', adminHash, 'Admin', 1);
        insertUser.run(2, 'Omar Khalid', 'staff_omar', staffHash, 'Staff', 1);
        insertUser.run(3, 'Maya Patel', 'staff_maya', staffHash, 'Staff', 0);
        db.exec(seedSql);
      }
    }
    return db;
  })();

  try {
    return await initPromise;
  } catch (err) {
    initPromise = null;
    throw err;
  }
}

export const dialect = {
  like: () => (isPostgres() ? 'ILIKE' : 'LIKE'),
  todaySql: () => (isPostgres() ? "to_char(CURRENT_DATE, 'YYYY-MM-DD')" : "date('now')"),
  datePlusDaysSql: () =>
    isPostgres()
      ? "to_char(CURRENT_DATE + (?::int * INTERVAL '1 day'), 'YYYY-MM-DD')"
      : "date('now', '+' || ? || ' days')",
  daysRemainingSql: (col) =>
    isPostgres()
      ? `(${col}::date - CURRENT_DATE)`
      : `CAST(julianday(${col}) - julianday(date('now')) AS INTEGER)`,
  yearMonthSql: (col) =>
    isPostgres()
      ? `substring(${col} FROM 1 FOR 7)`
      : `strftime('%Y-%m', ${col})`,
  currentYearMonthSql: () =>
    isPostgres()
      ? `to_char(CURRENT_DATE, 'YYYY-MM')`
      : `strftime('%Y-%m', 'now')`,
  dateOnlySql: (col) =>
    isPostgres() ? `substring(${col} FROM 1 FOR 10)` : `date(${col})`,
};

export async function closeDb() {
  initPromise = null;
  if (sqliteInstance) {
    sqliteInstance.close();
    sqliteInstance = null;
  }
  if (pgPool) {
    await pgPool.end();
    pgPool = null;
  }
}
