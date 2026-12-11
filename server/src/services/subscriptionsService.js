import {
  dbAll,
  dbGet,
  dbRun,
  dialect,
  withTransactionAsync,
} from '../db/connection.js';
import { syncExpiredSubscriptions } from '../db/expirySync.js';
import { AppError } from '../middleware/errorHandler.js';
import { addDaysISO, roundMoney, todayISO } from '../utils/helpers.js';

async function getWarningDays() {
  const row = await dbGet(
    'SELECT expiry_warning_days FROM gym_settings WHERE setting_id = 1'
  );
  return row ? Number(row.expiry_warning_days) : 7;
}

function enrichSubscription(row, warningDays) {
  const paid = roundMoney(row.paid_amount ?? 0);
  const price = roundMoney(row.price_snapshot);
  const balance = roundMoney(Math.max(0, price - paid));
  const daysRemaining =
    row.days_remaining !== null && row.days_remaining !== undefined
      ? Math.ceil(Number(row.days_remaining))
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
    duration_days: Number(row.duration_days),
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

function baseSubscriptionSelect() {
  return `
    SELECT
      s.*,
      m.full_name AS member_name,
      m.phone AS member_phone,
      p.plan_name,
      p.duration_days,
      u.full_name AS created_by_name,
      ${dialect.daysRemainingSql('s.end_date')} AS days_remaining,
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
}

export async function listSubscriptions({ search, status, plan_id, member_id } = {}) {
  await syncExpiredSubscriptions();
  const warningDays = await getWarningDays();
  const conditions = [];
  const params = [];
  const like = dialect.like();

  if (search && search.trim()) {
    conditions.push(
      `(m.full_name ${like} ? OR m.phone ${like} ? OR p.plan_name ${like} ?)`
    );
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
        `s.status = 'Active' AND s.end_date >= ${dialect.todaySql()} AND s.end_date <= ${dialect.datePlusDaysSql()}`
      );
      params.push(warningDays);
    } else if (['Active', 'Expired', 'Cancelled'].includes(status)) {
      conditions.push('s.status = ?');
      params.push(status);
    }
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await dbAll(
    `${baseSubscriptionSelect()}
     ${whereClause}
     ORDER BY s.subscription_id DESC`,
    params
  );

  return rows.map((row) => enrichSubscription(row, warningDays));
}

export async function getSubscriptionById(subscriptionId) {
  await syncExpiredSubscriptions();
  const warningDays = await getWarningDays();

  const row = await dbGet(
    `${baseSubscriptionSelect()} WHERE s.subscription_id = ?`,
    [subscriptionId]
  );

  if (!row) {
    throw new AppError(404, 'Subscription not found.');
  }

  const payments = await dbAll(
    `SELECT pay.*, u.full_name AS recorded_by_name
     FROM payments pay
     JOIN users u ON u.user_id = pay.recorded_by
     WHERE pay.subscription_id = ?
     ORDER BY pay.payment_date DESC, pay.payment_id DESC`,
    [subscriptionId]
  );

  return {
    subscription: enrichSubscription(row, warningDays),
    payments,
  };
}

export async function createSubscription(data, actingUserId) {
  await syncExpiredSubscriptions();

  const created = await withTransactionAsync(async (tx) => {
    const member = await tx.get(
      'SELECT member_id, status FROM members WHERE member_id = ?',
      [data.member_id]
    );
    if (!member) {
      throw new AppError(404, 'Member not found.');
    }
    if (member.status !== 'Active') {
      throw new AppError(400, 'Cannot create a subscription for an inactive member.');
    }

    const plan = await tx.get(
      'SELECT plan_id, plan_name, duration_days, price, is_active FROM membership_plans WHERE plan_id = ?',
      [data.plan_id]
    );
    if (!plan) {
      throw new AppError(404, 'Membership plan not found.');
    }
    if (Number(plan.is_active) !== 1) {
      throw new AppError(400, 'Cannot assign a deactivated membership plan.');
    }

    const activeSub = await tx.get(
      `SELECT subscription_id, end_date FROM subscriptions WHERE member_id = ? AND status = 'Active'`,
      [data.member_id]
    );

    const startDate = data.start_date || todayISO();
    const endDate = addDaysISO(startDate, plan.duration_days);
    const priceSnapshot = roundMoney(plan.price);
    const initialStatus = endDate < todayISO() ? 'Expired' : 'Active';

    if (activeSub && initialStatus === 'Active') {
      if (!data.replace_active) {
        throw new AppError(
          409,
          'Member already has an active subscription. Use renew or cancel the existing subscription first.'
        );
      }
      await tx.run(
        `UPDATE subscriptions
         SET status = 'Expired', updated_at = CURRENT_TIMESTAMP
         WHERE subscription_id = ?`,
        [activeSub.subscription_id]
      );
    }

    const subscriptionId = await tx.insert(
      `INSERT INTO subscriptions (
         member_id, plan_id, start_date, end_date, price_snapshot, status, created_by
       ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        data.member_id,
        data.plan_id,
        startDate,
        endDate,
        priceSnapshot,
        initialStatus,
        actingUserId,
      ],
      'subscription_id'
    );

    let paymentId = null;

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

      const payDate =
        data.payment.payment_date ||
        new Date().toISOString().slice(0, 19).replace('T', ' ');
      if (payDate.slice(0, 10) > todayISO()) {
        throw new AppError(400, 'Payment date cannot be in the future.');
      }

      paymentId = await tx.insert(
        `INSERT INTO payments (
           subscription_id, amount, payment_date, payment_method, payment_status,
           reference_number, recorded_by, notes
         ) VALUES (?, ?, ?, ?, 'Completed', ?, ?, ?)`,
        [
          subscriptionId,
          payAmount,
          payDate,
          data.payment.payment_method,
          data.payment.reference_number ? data.payment.reference_number.trim() : null,
          actingUserId,
          data.payment.notes ? data.payment.notes.trim() : null,
        ],
        'payment_id'
      );
    }

    return { subscriptionId, paymentId };
  });

  const detail = await getSubscriptionById(created.subscriptionId);
  return {
    ...detail,
    payment_id: created.paymentId,
  };
}

export async function renewSubscription(subscriptionId, data, actingUserId) {
  await syncExpiredSubscriptions();
  const current = await dbGet(
    'SELECT * FROM subscriptions WHERE subscription_id = ?',
    [subscriptionId]
  );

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

export async function updateSubscription(subscriptionId, data, actingUser) {
  await syncExpiredSubscriptions();
  const existing = await dbGet(
    'SELECT * FROM subscriptions WHERE subscription_id = ?',
    [subscriptionId]
  );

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

  await dbRun(
    `UPDATE subscriptions
     SET end_date = ?, status = ?, updated_at = CURRENT_TIMESTAMP
     WHERE subscription_id = ?`,
    [nextEndDate, nextStatus, subscriptionId]
  );

  return getSubscriptionById(subscriptionId);
}
