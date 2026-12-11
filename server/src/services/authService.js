import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { getDb } from '../db/connection.js';
import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';
import { revokeToken } from '../middleware/auth.js';

function sanitizeUser(row) {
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

export function loginUser({ username, password }) {
  const db = getDb();
  const normalizedUsername = username.trim();

  const user = db
    .prepare(
      `SELECT user_id, full_name, username, password_hash, role, is_active, created_at, updated_at
       FROM users
       WHERE username = ?`
    )
    .get(normalizedUsername);

  if (!user) {
    throw new AppError(401, 'Invalid username or password.');
  }

  const passwordValid = bcrypt.compareSync(password, user.password_hash);
  if (!passwordValid) {
    throw new AppError(401, 'Invalid username or password.');
  }

  if (user.is_active !== 1) {
    throw new AppError(403, 'Your account has been deactivated. Contact an administrator.');
  }

  const token = jwt.sign(
    {
      sub: user.user_id,
      role: user.role,
      username: user.username,
      jti: crypto.randomUUID(),
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );

  return {
    token,
    expiresIn: env.jwtExpiresIn,
    user: sanitizeUser(user),
  };
}

export function logoutUser(token, exp) {
  revokeToken(token, exp);
  return { message: 'Logged out successfully.' };
}

export function changeOwnPassword(userId, { current_password, new_password }) {
  const db = getDb();
  const user = db
    .prepare(`SELECT user_id, password_hash, is_active FROM users WHERE user_id = ?`)
    .get(userId);

  if (!user || user.is_active !== 1) {
    throw new AppError(404, 'User account not found.');
  }

  const matchesCurrent = bcrypt.compareSync(current_password, user.password_hash);
  if (!matchesCurrent) {
    throw new AppError(400, 'Current password is incorrect.');
  }

  if (current_password === new_password) {
    throw new AppError(400, 'New password must be different from the current password.');
  }

  const newHash = bcrypt.hashSync(new_password, 10);
  db.prepare(
    `UPDATE users
     SET password_hash = ?, updated_at = CURRENT_TIMESTAMP
     WHERE user_id = ?`
  ).run(newHash, userId);

  return { message: 'Password updated successfully.' };
}
