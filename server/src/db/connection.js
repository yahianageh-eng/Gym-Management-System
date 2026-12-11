import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const PROJECT_ROOT = path.resolve(__dirname, '../../..');
export const DATABASE_DIR = path.join(PROJECT_ROOT, 'database');
export const SCHEMA_PATH = path.join(DATABASE_DIR, 'schema.sqlite.sql');
export const SEED_SQL_PATH = path.join(DATABASE_DIR, 'seed.sqlite.sql');
export const DEFAULT_DB_PATH = path.join(DATABASE_DIR, 'gym_mis.sqlite');

let dbInstance = null;

export function getDbPath() {
  if (process.env.DB_PATH) {
    return path.resolve(__dirname, '../..', process.env.DB_PATH);
  }
  return DEFAULT_DB_PATH;
}

export function getDb() {
  if (dbInstance) return dbInstance;

  const dbPath = getDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  const fkRow = db.prepare('PRAGMA foreign_keys;').get();
  if (!fkRow || fkRow.foreign_keys !== 1) {
    throw new Error('Failed to enable SQLite foreign key constraints.');
  }

  dbInstance = db;
  return dbInstance;
}

export function initDatabase() {
  const db = getDb();
  const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
  db.exec(schemaSql);

  // Ensure singleton gym_settings row always exists
  db.prepare(
    `INSERT OR IGNORE INTO gym_settings (setting_id, gym_name, gym_phone, gym_address, currency_symbol, expiry_warning_days)
     VALUES (1, 'IronCore Fitness', '+1-555-0100', '250 Athletic Blvd, Suite 100', '$', 7)`
  ).run();

  return db;
}

export function withTransaction(fn) {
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
      // Ignore rollback error if transaction already ended
    }
    throw err;
  }
}

export function closeDb() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}
