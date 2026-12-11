import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

// Isolated copy of the real seeded SQLite database
const tempDbPath = path.join(os.tmpdir(), `gym_mis_phase3_${Date.now()}.sqlite`);
const sourceDbPath = path.resolve(process.cwd(), '../database/gym_mis.sqlite');
fs.copyFileSync(sourceDbPath, tempDbPath);
process.env.DB_PATH = tempDbPath;

const { createApp } = await import('../app.js');
const { getDb, closeDb } = await import('../db/connection.js');

let server;
let baseUrl;
let adminToken;
let staffToken;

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
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });

  const adminLogin = await api('POST', '/api/auth/login', {
    body: { username: 'admin_sarah', password: 'Admin123!' },
  });
  adminToken = adminLogin.data.token;

  const staffLogin = await api('POST', '/api/auth/login', {
    body: { username: 'staff_omar', password: 'Staff123!' },
  });
  staffToken = staffLogin.data.token;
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

describe('Phase 3: Core Management, Transactions, Dashboard & Reports API', () => {
  let newMemberId;
  let newPlanId;
  let partialSubId;
  let partialPaymentId;
  let newTrainerId;

  it('rejects unauthenticated access to all Phase 3 endpoints (401)', async () => {
    for (const ep of [
      '/api/members',
      '/api/plans',
      '/api/subscriptions',
      '/api/payments',
      '/api/trainers',
      '/api/dashboard',
      '/api/reports/revenue',
    ]) {
      const res = await api('GET', ep);
      assert.equal(res.status, 401, `Expected 401 on ${ep}`);
    }
  });

  it('Members: CRUD, search/filter, duplicate phone rejection, and 360-degree detail', async () => {
    // List & filter
    const listRes = await api('GET', '/api/members?search=Alex&status=Active', {
      token: staffToken,
    });
    assert.equal(listRes.status, 200);
    assert.equal(listRes.data.members.length, 1);
    assert.equal(listRes.data.members[0].full_name, 'Alex Rivera');

    // Member 360 detail
    const detailRes = await api('GET', '/api/members/1', { token: staffToken });
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.data.subscriptions.length, 2);
    assert.equal(detailRes.data.payments.length, 2);
    assert.equal(detailRes.data.trainer_assignments.length, 2);

    // Create member
    const createRes = await api('POST', '/api/members', {
      token: staffToken,
      body: {
        full_name: 'Elena Morales',
        gender: 'Female',
        date_of_birth: '1997-05-14',
        phone: '+1-555-0188',
        email: 'elena.morales@example.com',
        emergency_contact: 'Carlos Morales +1-555-0189',
      },
    });
    assert.equal(createRes.status, 201);
    newMemberId = createRes.data.member.member_id;

    // Duplicate phone blocked
    const dupPhone = await api('POST', '/api/members', {
      token: staffToken,
      body: {
        full_name: 'Duplicate Phone Person',
        phone: '+1-555-0188',
        emergency_contact: 'Someone +1-555-0000',
      },
    });
    assert.equal(dupPhone.status, 409);

    // Future DOB rejected
    const badDob = await api('POST', '/api/members', {
      token: staffToken,
      body: {
        full_name: 'Future Person',
        phone: '+1-555-0177',
        date_of_birth: '2099-01-01',
        emergency_contact: 'Someone +1-555-0000',
      },
    });
    assert.equal(badDob.status, 400);

    // Update member
    const updateRes = await api('PUT', `/api/members/${newMemberId}`, {
      token: staffToken,
      body: { address: '77 Sunset Blvd' },
    });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.data.member.address, '77 Sunset Blvd');
  });

  it('Membership Plans: Admin-only writes, FK restriction on delete, and BR-03 price preservation', async () => {
    // Staff can read but not create
    const staffGet = await api('GET', '/api/plans', { token: staffToken });
    assert.equal(staffGet.status, 200);
    assert.ok(staffGet.data.plans.length >= 4);

    const staffPost = await api('POST', '/api/plans', {
      token: staffToken,
      body: { plan_name: 'Staff Plan', duration_days: 30, price: 30 },
    });
    assert.equal(staffPost.status, 403);

    // Admin creates new plan
    const createRes = await api('POST', '/api/plans', {
      token: adminToken,
      body: {
        plan_name: '6-Month Pro',
        description: '180 days full access',
        duration_days: 180,
        price: 200.0,
      },
    });
    assert.equal(createRes.status, 201);
    newPlanId = createRes.data.plan.plan_id;

    // Duplicate plan name blocked
    const dupPlan = await api('POST', '/api/plans', {
      token: adminToken,
      body: { plan_name: '6-Month Pro', duration_days: 180, price: 200 },
    });
    assert.equal(dupPlan.status, 409);

    // Hard delete of linked plan 1 blocked (409)
    const hardDelLinked = await api('DELETE', '/api/plans/1?hard=true', {
      token: adminToken,
    });
    assert.equal(hardDelLinked.status, 409);

    // BR-03: Updating plan 1 price does NOT alter existing subscription #4 price_snapshot (45.00)
    const subBefore = await api('GET', '/api/subscriptions/4', { token: adminToken });
    assert.equal(subBefore.data.subscription.price_snapshot, 45);

    const editPlan = await api('PUT', '/api/plans/1', {
      token: adminToken,
      body: { price: 55.0 },
    });
    assert.equal(editPlan.status, 200);
    assert.equal(editPlan.data.plan.price, 55);

    const subAfter = await api('GET', '/api/subscriptions/4', { token: adminToken });
    assert.equal(subAfter.data.subscription.price_snapshot, 45);
  });

  it('Subscriptions: auto end_date, BR-01, BR-05, transaction rollback, and expirySync', async () => {
    // BR-05: Cannot subscribe inactive member (member 5)
    const inactiveMember = await api('POST', '/api/subscriptions', {
      token: staffToken,
      body: { member_id: 5, plan_id: newPlanId, start_date: '2026-12-11' },
    });
    assert.equal(inactiveMember.status, 400);

    // BR-05: Cannot subscribe to deactivated plan (plan 4)
    const inactivePlan = await api('POST', '/api/subscriptions', {
      token: staffToken,
      body: { member_id: newMemberId, plan_id: 4, start_date: '2026-12-11' },
    });
    assert.equal(inactivePlan.status, 400);

    // Transaction rollback: inline payment exceeding plan price rolls back subscription insert
    const countBefore = getDb()
      .prepare('SELECT COUNT(*) AS cnt FROM subscriptions')
      .get().cnt;

    const failedTx = await api('POST', '/api/subscriptions', {
      token: staffToken,
      body: {
        member_id: newMemberId,
        plan_id: newPlanId,
        start_date: '2026-12-11',
        payment: { amount: 999, payment_method: 'Cash' },
      },
    });
    assert.equal(failedTx.status, 400);

    const countAfter = getDb()
      .prepare('SELECT COUNT(*) AS cnt FROM subscriptions')
      .get().cnt;
    assert.equal(countAfter, countBefore, 'Failed inline payment must roll back subscription');

    // Create subscription with valid partial payment (100 of 200)
    const created = await api('POST', '/api/subscriptions', {
      token: staffToken,
      body: {
        member_id: newMemberId,
        plan_id: newPlanId,
        start_date: '2026-12-11',
        payment: { amount: 100, payment_method: 'Card', reference_number: 'PART-1' },
      },
    });
    assert.equal(created.status, 201);
    partialSubId = created.data.subscription.subscription_id;
    partialPaymentId = created.data.payment_id;
    // BR-02: 2026-12-11 + 180 days = 2027-06-09
    assert.equal(created.data.subscription.end_date, '2027-06-09');
    assert.equal(created.data.subscription.price_snapshot, 200);
    assert.equal(created.data.subscription.paid_amount, 100);
    assert.equal(created.data.subscription.outstanding_balance, 100);
    assert.equal(created.data.subscription.payment_state, 'Partially Paid');

    // BR-01: Second Active subscription for same member blocked (409)
    const dupActive = await api('POST', '/api/subscriptions', {
      token: staffToken,
      body: { member_id: newMemberId, plan_id: 1, start_date: '2026-12-11' },
    });
    assert.equal(dupActive.status, 409);

    // RBAC: Staff cannot adjust end_date (403); Admin can (200)
    const staffEndDate = await api('PUT', `/api/subscriptions/${partialSubId}`, {
      token: staffToken,
      body: { end_date: '2027-06-15' },
    });
    assert.equal(staffEndDate.status, 403);

    const adminEndDate = await api('PUT', `/api/subscriptions/${partialSubId}`, {
      token: adminToken,
      body: { end_date: '2027-06-15' },
    });
    assert.equal(adminEndDate.status, 200);
    assert.equal(adminEndDate.data.subscription.end_date, '2027-06-15');

    // Expiry warning check using seeded subscription #4 (ends 2026-12-15, within 7 days of 2026-12-11)
    const expiringRes = await api('GET', '/api/subscriptions?status=Expiring%20Soon', {
      token: staffToken,
    });
    assert.equal(expiringRes.status, 200);
    assert.ok(expiringRes.data.subscriptions.some((s) => s.subscription_id === 4));

    // Renew expiring subscription #4 atomically
    const renewRes = await api('POST', '/api/subscriptions/4/renew', {
      token: staffToken,
      body: { plan_id: 2, payment: { amount: 120, payment_method: 'Cash' } },
    });
    assert.equal(renewRes.status, 201);
    assert.equal(renewRes.data.subscription.start_date, '2026-12-16');
    assert.equal(renewRes.data.subscription.status, 'Active');

    const oldSub4 = await api('GET', '/api/subscriptions/4', { token: staffToken });
    assert.equal(oldSub4.data.subscription.status, 'Expired');
  });

  it('Payments: remaining balance, overpayment rejection, receipt, Admin-only refund, and revenue exclusion', async () => {
    // Reject overpayment (> 100 remaining)
    const overpay = await api('POST', '/api/payments', {
      token: staffToken,
      body: {
        subscription_id: partialSubId,
        amount: 150,
        payment_method: 'Cash',
      },
    });
    assert.equal(overpay.status, 400);

    // Pay exact remaining balance (100)
    const finalPay = await api('POST', '/api/payments', {
      token: staffToken,
      body: {
        subscription_id: partialSubId,
        amount: 100,
        payment_method: 'Bank Transfer',
        reference_number: 'PART-2',
      },
    });
    assert.equal(finalPay.status, 201);
    assert.equal(finalPay.data.receipt.outstanding_balance, 0);
    assert.equal(finalPay.data.receipt.total_paid_for_subscription, 200);

    // Reject further payment once fully paid
    const extraPay = await api('POST', '/api/payments', {
      token: staffToken,
      body: { subscription_id: partialSubId, amount: 10, payment_method: 'Cash' },
    });
    assert.equal(extraPay.status, 400);

    // Receipt endpoint includes gym settings
    const receiptRes = await api('GET', `/api/payments/${partialPaymentId}/receipt`, {
      token: staffToken,
    });
    assert.equal(receiptRes.status, 200);
    assert.equal(receiptRes.data.receipt.gym.gym_name, 'IronCore Fitness');

    // Staff cannot refund/void (403); Admin can (200)
    const staffRefund = await api('PATCH', `/api/payments/${partialPaymentId}/status`, {
      token: staffToken,
      body: { payment_status: 'Refunded', notes: 'Staff attempt' },
    });
    assert.equal(staffRefund.status, 403);

    const adminRefund = await api('PATCH', `/api/payments/${partialPaymentId}/status`, {
      token: adminToken,
      body: { payment_status: 'Refunded', notes: 'Partial refund approved' },
    });
    assert.equal(adminRefund.status, 200);
    assert.equal(adminRefund.data.receipt.payment_status, 'Refunded');
    // Balance immediately reflects the refund (200 - 100 remaining completed = 100 outstanding)
    assert.equal(adminRefund.data.receipt.outstanding_balance, 100);
  });

  it('Trainers & Assignments: RBAC, BR-05, BR-06, atomic reassignment, and deactivation guard', async () => {
    // Staff cannot create trainer (403)
    const staffCreate = await api('POST', '/api/trainers', {
      token: staffToken,
      body: {
        full_name: 'Unauthorized Coach',
        phone: '+1-555-0299',
        specialization: 'Boxing',
      },
    });
    assert.equal(staffCreate.status, 403);

    // Admin creates trainer
    const createRes = await api('POST', '/api/trainers', {
      token: adminToken,
      body: {
        full_name: 'Coach Elena Novak',
        phone: '+1-555-0255',
        email: 'elena.novak@gym.com',
        specialization: 'Pilates & Core',
      },
    });
    assert.equal(createRes.status, 201);
    newTrainerId = createRes.data.trainer.trainer_id;

    // BR-05: Member 4 has no Active subscription -> assignment blocked (400)
    const noActiveSub = await api('POST', '/api/trainers/assignments', {
      token: staffToken,
      body: { member_id: 4, trainer_id: newTrainerId },
    });
    assert.equal(noActiveSub.status, 400);

    // Assign new trainer to newMemberId (who has Active subscription)
    const assign1 = await api('POST', '/api/trainers/assignments', {
      token: staffToken,
      body: { member_id: newMemberId, trainer_id: newTrainerId, notes: 'Core focus' },
    });
    assert.equal(assign1.status, 201);

    // Cannot deactivate trainer with active clients (400)
    const deactBlocked = await api('DELETE', `/api/trainers/${newTrainerId}`, {
      token: adminToken,
    });
    assert.equal(deactBlocked.status, 400);

    // BR-06: Second assignment without replace_existing blocked (409)
    const dupAssign = await api('POST', '/api/trainers/assignments', {
      token: staffToken,
      body: { member_id: newMemberId, trainer_id: 1 },
    });
    assert.equal(dupAssign.status, 409);

    // Atomic reassignment with replace_existing: true
    const reassign = await api('POST', '/api/trainers/assignments', {
      token: staffToken,
      body: { member_id: newMemberId, trainer_id: 1, replace_existing: true },
    });
    assert.equal(reassign.status, 201);
    assert.equal(reassign.data.assignment.trainer_id, 1);

    // Now newTrainerId has 0 active clients and can be deactivated
    const deactOk = await api('DELETE', `/api/trainers/${newTrainerId}`, {
      token: adminToken,
    });
    assert.equal(deactOk.status, 200);
    assert.equal(deactOk.data.trainer.status, 'Inactive');
  });

  it('Dashboard & Reports: accurate DB-driven revenue (excluding unpaid/refunded) and Admin-only reports', async () => {
    const dashRes = await api('GET', '/api/dashboard', { token: staffToken });
    assert.equal(dashRes.status, 200);
    const { kpis } = dashRes.data;

    // Verify exact revenue directly against SQLite Completed payments
    const expectedRevenue = getDb()
      .prepare(
        `SELECT ROUND(COALESCE(SUM(amount), 0), 2) AS total
         FROM payments WHERE payment_status = 'Completed'`
      )
      .get().total;
    assert.equal(kpis.total_revenue, expectedRevenue);
    assert.equal(dashRes.data.monthly_revenue_series.length, 6);
    assert.ok(Array.isArray(dashRes.data.recent_payments));
    assert.ok(Array.isArray(dashRes.data.recent_members));

    // Staff blocked from Reports (403)
    const staffReport = await api('GET', '/api/reports/revenue', {
      token: staffToken,
    });
    assert.equal(staffReport.status, 403);

    // Admin revenue report matches DB exactly
    const revReport = await api(
      'GET',
      '/api/reports/revenue?start_date=2026-01-01&end_date=2026-12-31',
      { token: adminToken }
    );
    assert.equal(revReport.status, 200);
    assert.equal(revReport.data.summary.net_revenue, expectedRevenue);
    assert.ok(revReport.data.by_method.length > 0);
    assert.ok(revReport.data.by_plan.length > 0);

    // Invalid date range rejected (400)
    const badRange = await api(
      'GET',
      '/api/reports/revenue?start_date=2026-12-31&end_date=2026-01-01',
      { token: adminToken }
    );
    assert.equal(badRange.status, 400);

    // Subscriptions & Trainer Workload reports
    const subReport = await api('GET', '/api/reports/subscriptions', {
      token: adminToken,
    });
    assert.equal(subReport.status, 200);
    assert.ok(subReport.data.stats.total > 0);
    assert.ok(subReport.data.plan_distribution.length > 0);

    const trainerReport = await api('GET', '/api/reports/trainers', {
      token: adminToken,
    });
    assert.equal(trainerReport.status, 200);
    assert.ok(trainerReport.data.trainers.length >= 3);
  });
});
