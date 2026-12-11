import { getDb, withTransaction } from '../db/connection.js';
import { AppError } from '../middleware/errorHandler.js';
import { roundMoney, todayISO } from '../utils/helpers.js';
import { getGymSettings } from './settingsService.js';

export function listPayments({
  search,
  payment_method,
  payment_status,
  subscription_id,
  member_id,
  start_date,
  end_date,
} = {}) {
  const db = getDb();
  const conditions = [];
  const params = [];

  if (search && search.trim()) {
    conditions.push(
      '(m.full_name LIKE ? OR pay.reference_number LIKE ? OR p.plan_name LIKE ?)'
    );
    const pattern = `%${search.trim()}%`;
    params.push(pattern, pattern, pattern);
  }
  if (payment_method && ['Cash', 'Card', 'Bank Transfer'].includes(payment_method)) {
    conditions.push('pay.payment_method = ?');
    params.push(payment_method);
  }
  if (payment_status && ['Completed', 'Refunded', 'Voided'].includes(payment_status)) {
    conditions.push('pay.payment_status = ?');
    params.push(payment_status);
  }
  if (subscription_id) {
    conditions.push('pay.subscription_id = ?');
    params.push(Number(subscription_id));
  }
  if (member_id) {
    conditions.push('s.member_id = ?');
    params.push(Number(member_id));
  }
  if (start_date) {
    conditions.push('date(pay.payment_date) >= date(?)');
    params.push(start_date);
  }
  if (end_date) {
    conditions.push('date(pay.payment_date) <= date(?)');
    params.push(end_date);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const payments = db
    .prepare(
      `SELECT
         pay.payment_id,
         pay.subscription_id,
         s.member_id,
         m.full_name AS member_name,
         m.phone AS member_phone,
         p.plan_name,
         s.price_snapshot,
         pay.amount,
         pay.payment_date,
         pay.payment_method,
         pay.payment_status,
         pay.reference_number,
         pay.notes,
         pay.recorded_by,
         u.full_name AS recorded_by_name,
         pay.created_at
       FROM payments pay
       JOIN subscriptions s ON s.subscription_id = pay.subscription_id
       JOIN members m ON m.member_id = s.member_id
       JOIN membership_plans p ON p.plan_id = s.plan_id
       JOIN users u ON u.user_id = pay.recorded_by
       ${whereClause}
       ORDER BY pay.payment_date DESC, pay.payment_id DESC`
    )
    .all(...params);

  let totalCollected = 0;
  let completedCount = 0;
  let refundedCount = 0;
  let voidedCount = 0;

  for (const row of payments) {
    if (row.payment_status === 'Completed') {
      totalCollected += Number(row.amount);
      completedCount += 1;
    } else if (row.payment_status === 'Refunded') {
      refundedCount += 1;
    } else if (row.payment_status === 'Voided') {
      voidedCount += 1;
    }
  }

  return {
    payments,
    summary: {
      total_collected: roundMoney(totalCollected),
      completed_count: completedCount,
      refunded_count: refundedCount,
      voided_count: voidedCount,
    },
  };
}

export function getPaymentReceipt(paymentId) {
  const db = getDb();
  const payment = db
    .prepare(
      `SELECT
         pay.payment_id,
         pay.subscription_id,
         pay.amount,
         pay.payment_date,
         pay.payment_method,
         pay.payment_status,
         pay.reference_number,
         pay.notes,
         u.full_name AS recorded_by_name,
         s.start_date,
         s.end_date,
         s.price_snapshot,
         s.status AS subscription_status,
         m.member_id,
         m.full_name AS member_name,
         m.phone AS member_phone,
         m.email AS member_email,
         p.plan_name,
         p.duration_days
       FROM payments pay
       JOIN subscriptions s ON s.subscription_id = pay.subscription_id
       JOIN members m ON m.member_id = s.member_id
       JOIN membership_plans p ON p.plan_id = s.plan_id
       JOIN users u ON u.user_id = pay.recorded_by
       WHERE pay.payment_id = ?`
    )
    .get(paymentId);

  if (!payment) {
    throw new AppError(404, 'Payment record not found.');
  }

  const paidTotal = roundMoney(
    db
      .prepare(
        `SELECT COALESCE(SUM(amount), 0) AS total
         FROM payments
         WHERE subscription_id = ? AND payment_status = 'Completed'`
      )
      .get(payment.subscription_id).total
  );

  const outstandingBalance = roundMoney(Math.max(0, payment.price_snapshot - paidTotal));
  const gym = getGymSettings();

  return {
    receipt: {
      ...payment,
      total_paid_for_subscription: paidTotal,
      outstanding_balance: outstandingBalance,
      gym,
    },
  };
}

export function recordPayment(data, actingUserId) {
  const result = withTransaction((db) => {
    const sub = db
      .prepare(
        `SELECT subscription_id, member_id, price_snapshot, status
         FROM subscriptions
         WHERE subscription_id = ?`
      )
      .get(data.subscription_id);

    if (!sub) {
      throw new AppError(404, 'Subscription not found.');
    }
    if (sub.status === 'Cancelled') {
      throw new AppError(400, 'Cannot record a payment for a cancelled subscription.');
    }

    const paymentDate =
      data.payment_date || new Date().toISOString().slice(0, 19).replace('T', ' ');
    if (paymentDate.slice(0, 10) > todayISO()) {
      throw new AppError(400, 'Payment date cannot be in the future.');
    }

    const alreadyPaid = roundMoney(
      db
        .prepare(
          `SELECT COALESCE(SUM(amount), 0) AS total
           FROM payments
           WHERE subscription_id = ? AND payment_status = 'Completed'`
        )
        .get(data.subscription_id).total
    );

    const remaining = roundMoney(sub.price_snapshot - alreadyPaid);
    const amount = roundMoney(data.amount);

    if (remaining <= 0) {
      throw new AppError(400, 'This subscription is already fully paid.');
    }
    if (amount > remaining) {
      throw new AppError(
        400,
        `Payment amount (${amount}) exceeds remaining balance (${remaining}).`
      );
    }

    const insertRes = db
      .prepare(
        `INSERT INTO payments (
           subscription_id, amount, payment_date, payment_method, payment_status,
           reference_number, recorded_by, notes
         ) VALUES (?, ?, ?, ?, 'Completed', ?, ?, ?)`
      )
      .run(
        data.subscription_id,
        amount,
        paymentDate,
        data.payment_method,
        data.reference_number ? data.reference_number.trim() : null,
        actingUserId,
        data.notes ? data.notes.trim() : null
      );

    return Number(insertRes.lastInsertRowid);
  });

  return getPaymentReceipt(result);
}

export function updatePaymentStatus(paymentId, { payment_status, notes }) {
  const db = getDb();
  const existing = db
    .prepare('SELECT payment_id, payment_status, notes FROM payments WHERE payment_id = ?')
    .get(paymentId);

  if (!existing) {
    throw new AppError(404, 'Payment record not found.');
  }
  if (existing.payment_status !== 'Completed') {
    throw new AppError(
      400,
      `Payment is already marked as ${existing.payment_status} and cannot be changed.`
    );
  }

  db.prepare(
    `UPDATE payments
     SET payment_status = ?, notes = ?
     WHERE payment_id = ?`
  ).run(payment_status, notes.trim(), paymentId);

  return getPaymentReceipt(paymentId);
}
