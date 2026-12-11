import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';

// Point to an isolated copy of the real seeded SQLite database for testing
const tempDbPath = path.join(os.tmpdir(), `gym_mis_phase2_${Date.now()}.sqlite`);
const sourceDbPath = path.resolve(process.cwd(), '../database/gym_mis.sqlite');
fs.copyFileSync(sourceDbPath, tempDbPath);
process.env.DB_PATH = tempDbPath;

const { env } = await import('../config/env.js');
const { createApp } = await import('../app.js');
const { closeDb } = await import('../db/connection.js');

let server;
let baseUrl;
let adminToken;
let staffToken;

function assertNoSensitiveKeys(obj, contextLabel) {
  if (!obj || typeof obj !== 'object') return;
  if (Array.isArray(obj)) {
    obj.forEach((item) => assertNoSensitiveKeys(item, contextLabel));
    return;
  }
  for (const [key, value] of Object.entries(obj)) {
    assert.notEqual(
      key,
      'password_hash',
      `Exposed password_hash in ${contextLabel}`
    );
    assert.notEqual(key, 'password', `Exposed password in ${contextLabel}`);
    assertNoSensitiveKeys(value, contextLabel);
  }
}

async function api(method, endpoint, { token, body } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${baseUrl}${endpoint}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data = await res.json();
  assertNoSensitiveKeys(data, `${method} ${endpoint}`);
  return { status: res.status, data };
}

before(async () => {
  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  closeDb();
  fs.rmSync(tempDbPath, { force: true });
  fs.rmSync(`${tempDbPath}-wal`, { force: true });
  fs.rmSync(`${tempDbPath}-shm`, { force: true });
});

describe('Phase 2: Authentication, RBAC, Settings & Staff Users API', () => {
  it('rejects login with missing credentials (400)', async () => {
    const res = await api('POST', '/api/auth/login', { body: {} });
    assert.equal(res.status, 400);
    assert.equal(res.data.error, 'Validation failed.');
  });

  it('rejects login with incorrect username or password (401)', async () => {
    const wrongUser = await api('POST', '/api/auth/login', {
      body: { username: 'nonexistent', password: 'Admin123!' },
    });
    assert.equal(wrongUser.status, 401);

    const wrongPass = await api('POST', '/api/auth/login', {
      body: { username: 'admin_sarah', password: 'WrongPassword!' },
    });
    assert.equal(wrongPass.status, 401);
  });

  it('rejects login for deactivated staff account (403)', async () => {
    const res = await api('POST', '/api/auth/login', {
      body: { username: 'staff_maya', password: 'Staff123!' },
    });
    assert.equal(res.status, 403);
  });

  it('logs in Admin and Staff successfully and never exposes password_hash', async () => {
    const adminRes = await api('POST', '/api/auth/login', {
      body: { username: 'admin_sarah', password: 'Admin123!' },
    });
    assert.equal(adminRes.status, 200);
    assert.ok(adminRes.data.token);
    assert.equal(adminRes.data.user.role, 'Admin');
    adminToken = adminRes.data.token;

    const staffRes = await api('POST', '/api/auth/login', {
      body: { username: 'staff_omar', password: 'Staff123!' },
    });
    assert.equal(staffRes.status, 200);
    assert.ok(staffRes.data.token);
    assert.equal(staffRes.data.user.role, 'Staff');
    staffToken = staffRes.data.token;
  });

  it('rejects unauthorized requests, invalid JWTs, and expired JWTs (401)', async () => {
    const noToken = await api('GET', '/api/auth/me');
    assert.equal(noToken.status, 401);

    const badToken = await api('GET', '/api/auth/me', {
      token: 'not.a.valid.jwt',
    });
    assert.equal(badToken.status, 401);

    const expiredToken = jwt.sign(
      { sub: 1, role: 'Admin', username: 'admin_sarah' },
      env.jwtSecret,
      { expiresIn: -10 }
    );
    const expiredRes = await api('GET', '/api/auth/me', { token: expiredToken });
    assert.equal(expiredRes.status, 401);
    assert.match(expiredRes.data.error, /expired/i);
  });

  it('enforces RBAC on Settings (Staff can GET, only Admin can PUT)', async () => {
    const staffGet = await api('GET', '/api/settings', { token: staffToken });
    assert.equal(staffGet.status, 200);
    assert.equal(staffGet.data.settings.gym_name, 'IronCore Fitness');

    const staffPut = await api('PUT', '/api/settings', {
      token: staffToken,
      body: {
        gym_name: 'Hacked Gym',
        currency_symbol: '$',
        expiry_warning_days: 7,
      },
    });
    assert.equal(staffPut.status, 403);

    const invalidPut = await api('PUT', '/api/settings', {
      token: adminToken,
      body: {
        gym_name: 'IronCore Pro',
        currency_symbol: '€',
        expiry_warning_days: 0,
      },
    });
    assert.equal(invalidPut.status, 400);

    const adminPut = await api('PUT', '/api/settings', {
      token: adminToken,
      body: {
        gym_name: 'IronCore Pro Fitness',
        gym_phone: '+1-555-0999',
        gym_address: '500 Fitness Way',
        currency_symbol: '$',
        expiry_warning_days: 10,
      },
    });
    assert.equal(adminPut.status, 200);
    assert.equal(adminPut.data.settings.gym_name, 'IronCore Pro Fitness');
    assert.equal(adminPut.data.settings.expiry_warning_days, 10);
  });

  it('blocks Staff from all /api/users endpoints (403)', async () => {
    const listRes = await api('GET', '/api/users', { token: staffToken });
    assert.equal(listRes.status, 403);

    const createRes = await api('POST', '/api/users', {
      token: staffToken,
      body: {
        full_name: 'Unauthorized Staff',
        username: 'unauth_staff',
        password: 'Password123!',
        role: 'Staff',
      },
    });
    assert.equal(createRes.status, 403);
  });

  it('allows Admin to list, create, update, and deactivate staff accounts safely', async () => {
    const listRes = await api('GET', '/api/users', { token: adminToken });
    assert.equal(listRes.status, 200);
    assert.ok(listRes.data.users.length >= 3);

    const createRes = await api('POST', '/api/users', {
      token: adminToken,
      body: {
        full_name: 'Tariq Mansour',
        username: 'staff_tariq',
        password: 'NewStaff123!',
        role: 'Staff',
      },
    });
    assert.equal(createRes.status, 201);
    const createdId = createRes.data.user.user_id;
    assert.equal(createRes.data.user.username, 'staff_tariq');

    const updateRes = await api('PUT', `/api/users/${createdId}`, {
      token: adminToken,
      body: { full_name: 'Tariq M. Updated', role: 'Admin' },
    });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.data.user.role, 'Admin');

    // Admin cannot deactivate themselves
    const selfDelete = await api('DELETE', '/api/users/1', { token: adminToken });
    assert.equal(selfDelete.status, 400);

    // Deactivate newly created account
    const deactivateRes = await api('DELETE', `/api/users/${createdId}`, {
      token: adminToken,
    });
    assert.equal(deactivateRes.status, 200);
    assert.equal(deactivateRes.data.user.is_active, false);
  });

  it('validates and updates user password via /api/auth/change-password', async () => {
    const wrongCurrent = await api('PUT', '/api/auth/change-password', {
      token: staffToken,
      body: { current_password: 'WrongPassword!', new_password: 'NewSecure99!' },
    });
    assert.equal(wrongCurrent.status, 400);

    const weakNew = await api('PUT', '/api/auth/change-password', {
      token: staffToken,
      body: { current_password: 'Staff123!', new_password: 'short' },
    });
    assert.equal(weakNew.status, 400);

    const okChange = await api('PUT', '/api/auth/change-password', {
      token: staffToken,
      body: { current_password: 'Staff123!', new_password: 'NewSecure99!' },
    });
    assert.equal(okChange.status, 200);

    // Old password must fail, new password must succeed
    const oldLogin = await api('POST', '/api/auth/login', {
      body: { username: 'staff_omar', password: 'Staff123!' },
    });
    assert.equal(oldLogin.status, 401);

    const newLogin = await api('POST', '/api/auth/login', {
      body: { username: 'staff_omar', password: 'NewSecure99!' },
    });
    assert.equal(newLogin.status, 200);
  });

  it('revokes token on logout so it cannot be reused (401)', async () => {
    const logoutRes = await api('POST', '/api/auth/logout', {
      token: staffToken,
    });
    assert.equal(logoutRes.status, 200);

    const afterLogout = await api('GET', '/api/auth/me', { token: staffToken });
    assert.equal(afterLogout.status, 401);
  });
});
