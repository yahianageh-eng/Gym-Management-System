import { initDatabase, closeDb, getDbPath } from './connection.js';

try {
  await initDatabase();
  console.log(`Database schema initialized successfully at: ${getDbPath()}`);
} finally {
  await closeDb();
}
