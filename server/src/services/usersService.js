import bcrypt from 'bcryptjs';
import { getDb } from '../db/connection.js';
import { AppError } from '../middleware/errorHandler.js';

const SAFE_USER_COLUMNS = `user_id, full_name, username, role, is_active, created_at, updated_at`;

function formatUser(row) {
  return {
    user_id: row.user_id,
    full_name: row.full_name,
    username: row.username,
    role: row.role,
    is_active: Boolean(row.is_active),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function listUsers({ search, role, is_active } = {}) {
  const db = getDb();
  const conditions = [];
  const params = [];

  if (search && search.trim()) {
    conditions.push('(full_name LIKE ? OR username LIKE ?)');
    const pattern = `%${search.trim()}%`;
    params.push(pattern, pattern);
  }
  if (role && ['Admin', 'Staff'].includes(role)) {
    conditions.push('role = ?');
    params.push(role);
  }
  if (is_active !== undefined && is_active !== '') {
    const activeInt = is_active === 'true' || is_active === '1' || is_active === true ? 1 : 0;
    conditions.push('is_active = ?');
    params.push(activeInt);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db
    .prepare(
      `SELECT ${SAFE_USER_COLUMNS}
       FROM users
       ${whereClause}
       ORDER BY is_active DESC, full_name ASC`
    )
    .all(...params);

  return rows.map(formatUser);
}

export function getUserById(userId) {
  const db = getDb();
  const row = db
    .prepare(`SELECT ${SAFE_USER_COLUMNS} FROM users WHERE user_id = ?`)
    .get(userId);

  if (!row) {
    throw new AppError(404, 'Staff account not found.');
  }
  return formatUser(row);
}

export function createUser({ full_name, username, password, role }) {
  const db = getDb();
  const normalizedUsername = username.trim();

  const existing = db
    .prepare('SELECT user_id FROM users WHERE username = ?')
    .get(normalizedUsername);
  if (existing) {
    throw new AppError(409, 'Username is already taken.');
  }

  const passwordHash = bcrypt.hashSync(password, 10);
  const result = db
    .prepare(
      `INSERT INTO users (full_name, username, password_hash, role, is_active)
       VALUES (?, ?, ?, ?, 1)`
    )
    .run(full_name.trim(), normalizedUsername, passwordHash, role);

  return getUserById(Number(result.lastInsertRowid));
}

export function updateUser(targetUserId, actingUserId, data) {
  const db = getDb();
  const existing = db
    .prepare(`SELECT ${SAFE_USER_COLUMNS} FROM users WHERE user_id = ?`)
    .get(targetUserId);

  if (!existing) {
    throw new AppError(404, 'Staff account not found.');
  }

  const nextFullName = data.full_name !== undefined ? data.full_name.trim() : existing.full_name;
  const nextUsername = data.username !== undefined ? data.username.trim() : existing.username;
  const nextRole = data.role !== undefined ? data.role : existing.role;
  const nextIsActive =
    data.is_active !== undefined ? (data.is_active ? 1 : 0) : existing.is_active;

  // Prevent Admin from deactivating or demoting their own active account
  if (targetUserId === actingUserId) {
    if (nextIsActive === 0) {
      throw new AppError(400, 'You cannot deactivate your own account.');
    }
    if (nextRole !== 'Admin') {
      throw new AppError(400, 'You cannot remove your own Admin role.');
    }
  }

  // Ensure at least one active Admin remains in the system
  if (existing.role === 'Admin' && existing.is_active === 1 && (nextRole !== 'Admin' || nextIsActive === 0)) {
    const activeAdminCount = db
      .prepare(`SELECT COUNT(*) AS cnt FROM users WHERE role = 'Admin' AND is_active = 1`)
      .get().cnt;
    if (activeAdminCount <= 1) {
      throw new AppError(400, 'At least one active Admin account must remain.');
    }
  }

  // Check duplicate username if changed
  if (nextUsername !== existing.username) {
    const dup = db
      .prepare('SELECT user_id FROM users WHERE username = ? AND user_id != ?')
      .get(nextUsername, targetUserId);
    if (dup) {
      throw new AppError(409, 'Username is already taken.');
    }
  }

  if (data.password) {
    const passwordHash = bcrypt.hashSync(data.password, 10);
    db.prepare(
      `UPDATE users
       SET full_name = ?, username = ?, role = ?, is_active = ?, password_hash = ?, updated_at = CURRENT_TIMESTAMP
       WHERE user_id = ?`
    ).run(nextFullName, nextUsername, nextRole, nextIsActive, passwordHash, targetUserId);
  } else {
    db.prepare(
      `UPDATE users
       SET full_name = ?, username = ?, role = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP
       WHERE user_id = ?`
    ).run(nextFullName, nextUsername, nextRole, nextIsActive, targetUserId);
  }

  return getUserById(targetUserId);
}

export function deactivateUser(targetUserId, actingUserId) {
  return updateUser(targetUserId, actingUserId, { is_active: false });
}
