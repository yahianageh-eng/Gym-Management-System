import fs from 'node:fs';
import bcrypt from 'bcryptjs';
import {
  initDatabase,
  withTransaction,
  closeDb,
  getDbPath,
  SEED_SQL_PATH,
} from './connection.js';

const shouldReset = process.argv.includes('--reset');

async function runSeed() {
  const dbPath = getDbPath();
  if (shouldReset && fs.existsSync(dbPath)) {
    fs.rmSync(dbPath, { force: true });
    fs.rmSync(`${dbPath}-wal`, { force: true });
    fs.rmSync(`${dbPath}-shm`, { force: true });
    console.log('Existing SQLite database removed for clean reset.');
  }

  await initDatabase();

  const adminHash = bcrypt.hashSync('Admin123!', 10);
  const staffHash = bcrypt.hashSync('Staff123!', 10);

  const seedSql = fs.readFileSync(SEED_SQL_PATH, 'utf8');

  withTransaction((db) => {
    const insertUser = db.prepare(
      `INSERT OR IGNORE INTO users (user_id, full_name, username, password_hash, role, is_active)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    insertUser.run(1, 'Sarah Jenkins', 'admin_sarah', adminHash, 'Admin', 1);
    insertUser.run(2, 'Omar Khalid', 'staff_omar', staffHash, 'Staff', 1);
    insertUser.run(3, 'Maya Patel', 'staff_maya', staffHash, 'Staff', 0);

    db.exec(seedSql);
  });

  console.log(`Database seeded successfully at: ${dbPath}`);
  console.log('Development login credentials:');
  console.log('  Admin -> username: admin_sarah | password: Admin123!');
  console.log('  Staff -> username: staff_omar  | password: Staff123!');
}

try {
  await runSeed();
} finally {
  await closeDb();
}
