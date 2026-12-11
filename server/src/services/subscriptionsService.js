import { getDb, withTransaction } from '../db/connection.js';
import { syncExpiredSubscriptions } from '../db/expirySync.js';
import { AppError } from '../middleware/errorHandler.js';
import { addDaysISO, roundMoney, todayISO } from '../utils/helpers.js';

function getWarningDays() {
  const db = getDb();
  const row = db
    .prepare('SELECT expiry_warning_days FROM gym_settings WHERE setting_id = 1')
    .get();
  return row ? row.expiry_warning_days : 7;
}

function enrichSubscription(row, warningDays) {
  const paid = roundMoney(row.paid_amount ?? 0);
  const price = roundMoney(row.price_snapshot);
  const balance = roundMoney(Math.max(0, price - paid));
  const daysRemaining =
    row.days_remaining !== null && row.days_remaining !== undefined
      ? Math.ceil(row.days_remaining)
      : null;

  const isExpiringSoon =
    row.status === 'Active' &&
    daysRemaining !== null &&
    daysRemaining >= 0 &&
    daysRemaining <= warningDays;

  return {
    subscription_id: row.subscription_id,
    member_id: row.member_id,
    member_name: row.member_name,
    member_phone: row.member_phone,
    plan_id: row.plan_id,
    plan_name: row.plan_name,
    duration_days: row.duration_days,
    start_date: row.start_date,
    end_date: row.end_date,
    price_snapshot: price,
    paid_amount: paid,
    outstanding_balance: balance,
    payment_state:
      balance <= 0 ? 'Paid' : paid > 0 ? 'Partially Paid' : 'Unpaid',
    status: row.status,
    days_remaining: daysRemaining,
    is_expiring_soon: isExpiringSoon,
    created_by: row.created_by,
    created_by_name: row.created_by_name,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

const BASE_SUBSCRIPTION_SELECT = `
  SELECT
    s.*,
    m.full_name AS member_name,
    m.phone AS member_phone,
    p.plan_name,
    p.duration_days,
    u.full_name AS created_by_name,
    CAST(julianday(s.end_date) - julianday(date('now')) AS INTEGER) AS days_remaining,
    COALESCE((
      SELECT SUM(pay.amount)
      FROM payments pay
      WHERE pay.subscription_id = s.subscription_id AND pay.payment_status = 'Completed'
    ), 0) AS paid_amount
  FROM subscriptions s
  JOIN members m ON m.member_id = s.member_id
  JOIN membership_plans p ON p.plan_id = s.plan_id
  JOIN users u ON u.user_id = s.created_by
`;

export function listSubscriptions({ search, status, plan_id, member_id } = {}) {
  syncExpiredSubscriptions();
  const db = getDb();
  const warningDays = getWarningDays();
  const conditions = [];
  const params = [];

  if (search && search.trim()) {
    conditions.push('(m.full_name LIKE ? OR m.phone LIKE ? OR p.plan_name LIKE ?)');
    const pattern = `%${search.trim()}%`;
    params.push(pattern, pattern, pattern);
  }
  if (plan_id) {
    conditions.push('s.plan_id = ?');
    params.push(Number(plan_id));
  }
  if (member_id) {
    conditions.push('s.member_id = ?');
    params.push(Number(member_id));
  }
  if (status) {
    if (status === 'Expiring Soon') {
      conditions.push(
        `s.status = 'Active' AND s.end_date >= date('now') AND s.end_date <= date('now', '+' || ? || ' days')`
      );
      params.push(warningDays);
    } else if (['Active', 'Expired', 'Cancelled'].includes(status)) {
      conditions.push('s.status = ?');
      params.push(status);
    }
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db
    .prepare(
      `${BASE_SUBSCRIPTION_SELECT}
       ${whereClause}
       ORDER BY s.subscription_id DESC`
    )
    .all(...params);

  return rows.map((row) => enrichSubscription(row, warningDays));
}

export function getSubscriptionById(subscriptionId) {
  syncExpiredSubscriptions();
  const db = getDb();
  const warningDays = getWarningDays();

  const row = db
    .prepare(`${BASE_SUBSCRIPTION_SELECT} WHERE s.subscription_id = ?`)
    .get(subscriptionId);

  if (!row) {
    throw new AppError(404, 'Subscription not found.');
  }

  const payments = db
    .prepare(
      `SELECT pay.*, u.full_name AS recorded_by_name
       FROM payments pay
       JOIN users u ON u.user_id = pay.recorded_by
       WHERE pay.subscription_id = ?
       ORDER BY pay.payment_date DESC, pay.payment_id DESC`
    )
    .all(subscriptionId);

  return {
    subscription: enrichSubscription(row, warningDays),
    payments,
  };
}

export function createSubscription(data, actingUserId) {
  syncExpiredSubscriptions();

  const created = withTransaction((db) => {
    // BR-05: Member must exist and be Active
    const member = db
      .prepare('SELECT member_id, status FROM members WHERE member_id = ?')
      .get(data.member_id);
    if (!member) {
      throw new AppError(404, 'Member not found.');
    }
    if (member.status !== 'Active') {
      throw new AppError(400, 'Cannot create a subscription for an inactive member.');
    }

    // BR-05: Plan must exist and be Active
    const plan = db
      .prepare(
        'SELECT plan_id, plan_name, duration_days, price, is_active FROM membership_plans WHERE plan_id = ?'
      )
      .get(data.plan_id);
    if (!plan) {
      throw new AppError(404, 'Membership plan not found.');
    }
    if (plan.is_active !== 1) {
      throw new AppError(400, 'Cannot assign a deactivated membership plan.');
    }

    // BR-01: At most one Active subscription per member
    const activeSub = db
      .prepare(
        `SELECT subscription_id, end_date FROM subscriptions WHERE member_id = ? AND status = 'Active'`
      )
      .get(data.member_id);

    const startDate = data.start_date || todayISO();
    const endDate = addDaysISO(startDate, plan.duration_days); // BR-02
    const priceSnapshot = roundMoney(plan.price); // BR-03
    const initialStatus = endDate < todayISO() ? 'Expired' : 'Active';

    if (activeSub && initialStatus === 'Active') {
      if (!data.replace_active) {
        throw new AppError(
          409,
          'Member already has an active subscription. Use renew or cancel the existing subscription first.'
        );
      }
      db.prepare(
        `UPDATE subscriptions
         SET status = 'Expired', updated_at = CURRENT_TIMESTAMP
         WHERE subscription_id = ?`
      ).run(activeSub.subscription_id);
    }

    const subResult = db
      .prepare(
        `INSERT INTO subscriptions (
           member_id, plan_id, start_date, end_date, price_snapshot, status, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        data.member_id,
        data.plan_id,
        startDate,
        endDate,
        priceSnapshot,
        initialStatus,
        actingUserId
      );

    const subscriptionId = Number(subResult.lastInsertRowid);
    let paymentId = null;

    // Optional atomic inline payment
    if (data.payment) {
      const payAmount = roundMoney(data.payment.amount);
      if (payAmount <= 0) {
        throw new AppError(400, 'Payment amount must be greater than zero.');
      }
      if (payAmount > priceSnapshot) {
        throw new AppError(
          400,
          `Payment amount (${payAmount}) cannot exceed subscription price (${priceSnapshot}).`
        );
      }

      const payDate = data.payment.payment_date || new Date().toISOString().slice(0, 19).replace('T', ' ');
      if (payDate.slice(0, 10) > todayISO()) {
        throw new AppError(400, 'Payment date cannot be in the future.');
      }

      const payResult = db
        .prepare(
          `INSERT INTO payments (
             subscription_id, amount, payment_date, payment_method, payment_status,
             reference_number, recorded_by, notes
           ) VALUES (?, ?, ?, ?, 'Completed', ?, ?, ?)`
        )
        .run(
          subscriptionId,
          payAmount,
          payDate,
          data.payment.payment_method,
          data.payment.reference_number ? data.payment.reference_number.trim() : null,
          actingUserId,
          data.payment.notes ? data.payment.notes.trim() : null
        );
      paymentId = Number(payResult.lastInsertRowid);
    }

    return { subscriptionId, paymentId };
  });

  const detail = getSubscriptionById(created.subscriptionId);
  return {
    ...detail,
    payment_id: created.paymentId,
  };
}

export function renewSubscription(subscriptionId, data, actingUserId) {
  syncExpiredSubscriptions();
  const db = getDb();
  const current = db
    .prepare('SELECT * FROM subscriptions WHERE subscription_id = ?')
    .get(subscriptionId);

  if (!current) {
    throw new AppError(404, 'Subscription to renew not found.');
  }

  const defaultStart =
    current.status === 'Active' && current.end_date >= todayISO()
      ? addDaysISO(current.end_date, 1)
      : todayISO();

  return createSubscription(
    {
      member_id: current.member_id,
      plan_id: data.plan_id || current.plan_id,
      start_date: data.start_date || defaultStart,
      payment: data.payment,
      replace_active: true,
    },
    actingUserId
  );
}

export function updateSubscription(subscriptionId, data, actingUser) {
  syncExpiredSubscriptions();
  const db = getDb();
  const existing = db
    .prepare('SELECT * FROM subscriptions WHERE subscription_id = ?')
    .get(subscriptionId);

  if (!existing) {
    throw new AppError(404, 'Subscription not found.');
  }

  if (data.end_date !== undefined && actingUser.role !== 'Admin') {
    throw new AppError(403, 'Only Administrators can manually adjust subscription end dates.');
  }

  const nextEndDate = data.end_date !== undefined ? data.end_date : existing.end_date;
  if (nextEndDate <= existing.start_date) {
    throw new AppError(400, 'Subscription end date must be after start date.');
  }

  const nextStatus = data.status !== undefined ? data.status : existing.status;

  if (existing.status === 'Cancelled' && nextStatus === 'Cancelled' && data.end_date === undefined) {
    throw new AppError(400, 'Subscription is already cancelled.');
  }

  db.prepare(
    `UPDATE subscriptions
     SET end_date = ?, status = ?, updated_at = CURRENT_TIMESTAMP
     WHERE subscription_id = ?`
  ).run(nextEndDate, nextStatus, subscriptionId);

  return getSubscriptionById(subscriptionId);
}
