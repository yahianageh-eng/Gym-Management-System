import { initDatabase, closeDb, getDbPath } from './connection.js';

try {
  initDatabase();
  console.log(`Database schema initialized successfully at: ${getDbPath()}`);
} finally {
  closeDb();
}
