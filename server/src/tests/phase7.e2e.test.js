import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

const tempDbPath = path.join(os.tmpdir(), `gym_mis_phase7_e2e_${Date.now()}.sqlite`);
const sourceDbPath = path.resolve(process.cwd(), '../database/gym_mis.sqlite');
fs.copyFileSync(sourceDbPath, tempDbPath);
process.env.DB_PATH = tempDbPath;

const { createApp } = await import('../app.js');
const { getDb, closeDb } = await import('../db/connection.js');

let server;
let baseUrl;
let adminToken;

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
  return { status: res.status, data };
}

before(async () => {
  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });

  const login = await api('POST', '/api/auth/login', {
    body: { username: 'admin_sarah', password: 'Admin123!' },
  });
  assert.equal(login.status, 200);
  adminToken = login.data.token;
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  closeDb();
  fs.rmSync(tempDbPath, { force: true });
  fs.rmSync(`${tempDbPath}-wal`, { force: true });
  fs.rmSync(`${tempDbPath}-shm`, { force: true });
});

describe('Phase 7 Full End-to-End Workflows (A through F)', () => {
  let memberId;
  let planId;
  let subId;
  let renewedSubId;
  let trainerId;
  let newStaffToken;

  it('Workflow A: Member Registration -> Search -> Profile -> Edit -> Deactivate -> Reactivate', async () => {
    const create = await api('POST', '/api/members', {
      token: adminToken,
      body: {
        full_name: 'Jordan Blake',
        gender: 'Male',
        date_of_birth: '1993-07-22',
        phone: '+1-555-0701',
        email: 'jordan.blake@example.com',
        address: '99 Harbor Way',
        emergency_contact: 'Sam Blake +1-555-0702',
      },
    });
    assert.equal(create.status, 201);
    memberId = create.data.member.member_id;

    const search = await api('GET', '/api/members?search=Jordan', { token: adminToken });
    assert.equal(search.status, 200);
    assert.equal(search.data.members.length, 1);

    const profile = await api('GET', `/api/members/${memberId}`, { token: adminToken });
    assert.equal(profile.status, 200);
    assert.equal(profile.data.member.full_name, 'Jordan Blake');

    const edit = await api('PUT', `/api/members/${memberId}`, {
      token: adminToken,
      body: { address: '120 Harbor Way' },
    });
    assert.equal(edit.status, 200);
    assert.equal(edit.data.member.address, '120 Harbor Way');

    const deactivate = await api('DELETE', `/api/members/${memberId}`, { token: adminToken });
    assert.equal(deactivate.status, 200);
    assert.equal(deactivate.data.member.status, 'Inactive');

    const reactivate = await api('PUT', `/api/members/${memberId}`, {
      token: adminToken,
      body: { status: 'Active' },
    });
    assert.equal(reactivate.status, 200);
    assert.equal(reactivate.data.member.status, 'Active');
  });

  it('Workflow B: Plan -> Subscription -> Partial & Full Payment -> Renewal -> History', async () => {
    const plan = await api('POST', '/api/plans', {
      token: adminToken,
      body: {
        plan_name: 'Bi-Monthly Flex',
        description: '60-day flexible access',
        duration_days: 60,
        price: 80.0,
      },
    });
    assert.equal(plan.status, 201);
    planId = plan.data.plan.plan_id;

    const sub = await api('POST', '/api/subscriptions', {
      token: adminToken,
      body: {
        member_id: memberId,
        plan_id: planId,
        start_date: '2026-12-11',
        payment: { amount: 30, payment_method: 'Cash' },
      },
    });
    assert.equal(sub.status, 201);
    subId = sub.data.subscription.subscription_id;
    assert.equal(sub.data.subscription.end_date, '2027-02-09');
    assert.equal(sub.data.subscription.price_snapshot, 80);
    assert.equal(sub.data.subscription.outstanding_balance, 50);
    assert.equal(sub.data.subscription.payment_state, 'Partially Paid');

    const payRest = await api('POST', '/api/payments', {
      token: adminToken,
      body: {
        subscription_id: subId,
        amount: 50,
        payment_method: 'Card',
        reference_number: 'E2E-REST',
      },
    });
    assert.equal(payRest.status, 201);
    assert.equal(payRest.data.receipt.outstanding_balance, 0);

    const renew = await api('POST', `/api/subscriptions/${subId}/renew`, {
      token: adminToken,
      body: {
        plan_id: planId,
        payment: { amount: 80, payment_method: 'Bank Transfer', reference_number: 'E2E-REN' },
      },
    });
    assert.equal(renew.status, 201);
    renewedSubId = renew.data.subscription.subscription_id;
    assert.equal(renew.data.subscription.start_date, '2027-02-10');

    const memberDetail = await api('GET', `/api/members/${memberId}`, { token: adminToken });
    assert.equal(memberDetail.data.subscriptions.length, 2);
  });

  it('Workflow C: Payment Receipt -> Overpayment Rejection -> Void & Revenue Verification', async () => {
    const overpay = await api('POST', '/api/payments', {
      token: adminToken,
      body: { subscription_id: renewedSubId, amount: 10, payment_method: 'Cash' },
    });
    assert.equal(overpay.status, 400);

    const subDetail = await api('GET', `/api/subscriptions/${renewedSubId}`, {
      token: adminToken,
    });
    const payId = subDetail.data.payments[0].payment_id;

    const receipt = await api('GET', `/api/payments/${payId}/receipt`, {
      token: adminToken,
    });
    assert.equal(receipt.status, 200);
    assert.equal(receipt.data.receipt.gym.gym_name, 'IronCore Fitness');

    const voidRes = await api('PATCH', `/api/payments/${payId}/status`, {
      token: adminToken,
      body: { payment_status: 'Voided', notes: 'Duplicate bank transfer test' },
    });
    assert.equal(voidRes.status, 200);
    assert.equal(voidRes.data.receipt.payment_status, 'Voided');
  });

  it('Workflow D: Create Trainer -> Assign -> Reassign -> Verify History', async () => {
    const tr = await api('POST', '/api/trainers', {
      token: adminToken,
      body: {
        full_name: 'Coach Marcus Bell',
        phone: '+1-555-0799',
        email: 'marcus.bell@gym.com',
        specialization: 'Functional Strength',
      },
    });
    assert.equal(tr.status, 201);
    trainerId = tr.data.trainer.trainer_id;

    const assign1 = await api('POST', '/api/trainers/assignments', {
      token: adminToken,
      body: { member_id: memberId, trainer_id: trainerId, notes: 'Initial onboarding' },
    });
    assert.equal(assign1.status, 201);

    const reassign = await api('POST', '/api/trainers/assignments', {
      token: adminToken,
      body: {
        member_id: memberId,
        trainer_id: 2,
        replace_existing: true,
        notes: 'Switched to HIIT focus',
      },
    });
    assert.equal(reassign.status, 201);
    assert.equal(reassign.data.assignment.trainer_id, 2);

    const history = await api('GET', `/api/trainers/assignments?member_id=${memberId}`, {
      token: adminToken,
    });
    assert.equal(history.status, 200);
    assert.equal(history.data.assignments.length, 2);
    assert.equal(history.data.assignments.filter((a) => a.status === 'Active').length, 1);
    assert.equal(history.data.assignments.filter((a) => a.status === 'Ended').length, 1);
  });

  it('Workflow E: Create Staff -> Login -> Verify Direct API Restrictions -> Change Password', async () => {
    const created = await api('POST', '/api/users', {
      token: adminToken,
      body: {
        full_name: 'Hana Youssef',
        username: 'staff_hana',
        password: 'InitialPass123!',
        role: 'Staff',
      },
    });
    assert.equal(created.status, 201);

    const login = await api('POST', '/api/auth/login', {
      body: { username: 'staff_hana', password: 'InitialPass123!' },
    });
    assert.equal(login.status, 200);
    newStaffToken = login.data.token;

    // Direct API restriction checks for Staff
    const r1 = await api('GET', '/api/reports/revenue', { token: newStaffToken });
    const r2 = await api('GET', '/api/users', { token: newStaffToken });
    const r3 = await api('PUT', '/api/settings', {
      token: newStaffToken,
      body: { gym_name: 'Blocked', currency_symbol: '$', expiry_warning_days: 7 },
    });
    const r4 = await api('POST', '/api/plans', {
      token: newStaffToken,
      body: { plan_name: 'Blocked Plan', duration_days: 30, price: 10 },
    });
    assert.equal(r1.status, 403);
    assert.equal(r2.status, 403);
    assert.equal(r3.status, 403);
    assert.equal(r4.status, 403);

    // Change own password
    const pwd = await api('PUT', '/api/auth/change-password', {
      token: newStaffToken,
      body: { current_password: 'InitialPass123!', new_password: 'UpdatedPass456!' },
    });
    assert.equal(pwd.status, 200);

    const relogin = await api('POST', '/api/auth/login', {
      body: { username: 'staff_hana', password: 'UpdatedPass456!' },
    });
    assert.equal(relogin.status, 200);
  });

  it('Workflow F: Dashboard KPIs & Reports Exactly Match SQLite Ground Truth', async () => {
    const db = getDb();
    const dash = await api('GET', '/api/dashboard', { token: adminToken });
    assert.equal(dash.status, 200);

    const dbTotalRevenue = db
      .prepare(
        `SELECT ROUND(COALESCE(SUM(amount), 0), 2) AS total
         FROM payments WHERE payment_status = 'Completed'`
      )
      .get().total;
    const dbActiveMembers = db
      .prepare(`SELECT COUNT(*) AS cnt FROM members WHERE status = 'Active'`)
      .get().cnt;
    const dbActiveSubs = db
      .prepare(`SELECT COUNT(*) AS cnt FROM subscriptions WHERE status = 'Active'`)
      .get().cnt;

    assert.equal(dash.data.kpis.total_revenue, dbTotalRevenue);
    assert.equal(dash.data.kpis.active_members, dbActiveMembers);
    assert.equal(dash.data.kpis.active_subscriptions, dbActiveSubs);

    const rev = await api('GET', '/api/reports/revenue', { token: adminToken });
    assert.equal(rev.status, 200);
    assert.equal(rev.data.summary.net_revenue, dbTotalRevenue);

    const subs = await api('GET', '/api/reports/subscriptions', { token: adminToken });
    assert.equal(subs.status, 200);
    assert.equal(subs.data.stats.active, dbActiveSubs);

    const trainers = await api('GET', '/api/reports/trainers', { token: adminToken });
    assert.equal(trainers.status, 200);
    assert.ok(trainers.data.trainers.some((t) => t.trainer_id === trainerId));
  });
});
