import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { getDb } from '../db/connection.js';
import { AppError } from './errorHandler.js';

// Lightweight server-side denylist for explicitly logged-out tokens
const revokedTokens = new Map();

function pruneExpiredRevokedTokens() {
  const nowSec = Math.floor(Date.now() / 1000);
  for (const [token, exp] of revokedTokens.entries()) {
    if (exp && exp <= nowSec) {
      revokedTokens.delete(token);
    }
  }
}

export function revokeToken(token, exp) {
  pruneExpiredRevokedTokens();
  revokedTokens.set(token, exp || Math.floor(Date.now() / 1000) + 86400);
}

export function isTokenRevoked(token) {
  pruneExpiredRevokedTokens();
  return revokedTokens.has(token);
}

export function authenticate(req, _res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError(401, 'Authentication required.');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new AppError(401, 'Authentication required.');
    }

    if (isTokenRevoked(token)) {
      throw new AppError(401, 'Session has been logged out. Please sign in again.');
    }

    let payload;
    try {
      payload = jwt.verify(token, env.jwtSecret);
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        throw new AppError(401, 'Authentication token has expired.');
      }
      throw new AppError(401, 'Invalid authentication token.');
    }

    const db = getDb();
    const user = db
      .prepare(
        `SELECT user_id, full_name, username, role, is_active, created_at, updated_at
         FROM users
         WHERE user_id = ?`
      )
      .get(payload.sub);

    if (!user) {
      throw new AppError(401, 'Authenticated user no longer exists.');
    }
    if (user.is_active !== 1) {
      throw new AppError(403, 'User account is deactivated.');
    }

    req.user = {
      user_id: user.user_id,
      full_name: user.full_name,
      username: user.username,
      role: user.role,
      is_active: Boolean(user.is_active),
      created_at: user.created_at,
      updated_at: user.updated_at,
    };
    req.authToken = token;
    req.authTokenExp = payload.exp;

    next();
  } catch (err) {
    next(err);
  }
}
