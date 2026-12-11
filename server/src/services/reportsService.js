import { getDb } from '../db/connection.js';
import { syncExpiredSubscriptions } from '../db/expirySync.js';
import { AppError } from '../middleware/errorHandler.js';
import { isValidISODate, roundMoney } from '../utils/helpers.js';
import { getGymSettings } from './settingsService.js';

function validateDateRange(start_date, end_date) {
  if (start_date && !isValidISODate(start_date)) {
    throw new AppError(400, 'Invalid start_date format (YYYY-MM-DD).');
  }
  if (end_date && !isValidISODate(end_date)) {
    throw new AppError(400, 'Invalid end_date format (YYYY-MM-DD).');
  }
  if (start_date && end_date && end_date < start_date) {
    throw new AppError(400, 'end_date cannot be earlier than start_date.');
  }
}

export function getRevenueReport({ start_date, end_date } = {}) {
  syncExpiredSubscriptions();
  validateDateRange(start_date, end_date);
  const db = getDb();

  const conditions = [];
  const params = [];

  if (start_date) {
    conditions.push('date(pay.payment_date) >= date(?)');
    params.push(start_date);
  }
  if (end_date) {
    conditions.push('date(pay.payment_date) <= date(?)');
    params.push(end_date);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const completedWhere = conditions.length
    ? `WHERE pay.payment_status = 'Completed' AND ${conditions.join(' AND ')}`
    : `WHERE pay.payment_status = 'Completed'`;

  const summaryRow = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN pay.payment_status = 'Completed' THEN pay.amount ELSE 0 END), 0) AS net_revenue,
         COALESCE(SUM(CASE WHEN pay.payment_status = 'Refunded'  THEN pay.amount ELSE 0 END), 0) AS refunded_total,
         COALESCE(SUM(CASE WHEN pay.payment_status = 'Voided'    THEN pay.amount ELSE 0 END), 0) AS voided_total,
         COUNT(CASE WHEN pay.payment_status = 'Completed' THEN 1 END) AS completed_count,
         COUNT(CASE WHEN pay.payment_status = 'Refunded'  THEN 1 END) AS refunded_count,
         COUNT(CASE WHEN pay.payment_status = 'Voided'    THEN 1 END) AS voided_count
       FROM payments pay
       ${whereClause}`
    )
    .get(...params);

  const byMethod = db
    .prepare(
      `SELECT
         pay.payment_method,
         COUNT(*) AS payment_count,
         COALESCE(SUM(pay.amount), 0) AS total_amount
       FROM payments pay
       ${completedWhere}
       GROUP BY pay.payment_method
       ORDER BY total_amount DESC`
    )
    .all(...params)
    .map((r) => ({ ...r, total_amount: roundMoney(r.total_amount) }));

  const byPlan = db
    .prepare(
      `SELECT
         p.plan_id,
         p.plan_name,
         COUNT(pay.payment_id) AS payment_count,
         COALESCE(SUM(pay.amount), 0) AS total_amount
       FROM payments pay
       JOIN subscriptions s ON s.subscription_id = pay.subscription_id
       JOIN membership_plans p ON p.plan_id = s.plan_id
       ${completedWhere}
       GROUP BY p.plan_id
       ORDER BY total_amount DESC`
    )
    .all(...params)
    .map((r) => ({ ...r, total_amount: roundMoney(r.total_amount) }));

  const monthlyRevenue = db
    .prepare(
      `SELECT
         strftime('%Y-%m', pay.payment_date) AS month,
         COUNT(*) AS payment_count,
         COALESCE(SUM(pay.amount), 0) AS total_amount
       FROM payments pay
       ${completedWhere}
       GROUP BY month
       ORDER BY month ASC`
    )
    .all(...params)
    .map((r) => ({ ...r, total_amount: roundMoney(r.total_amount) }));

  const payments = db
    .prepare(
      `SELECT
         pay.payment_id,
         pay.subscription_id,
         m.full_name AS member_name,
         p.plan_name,
         pay.amount,
         pay.payment_date,
         pay.payment_method,
         pay.payment_status,
         pay.reference_number,
         u.full_name AS recorded_by_name
       FROM payments pay
       JOIN subscriptions s ON s.subscription_id = pay.subscription_id
       JOIN members m ON m.member_id = s.member_id
       JOIN membership_plans p ON p.plan_id = s.plan_id
       JOIN users u ON u.user_id = pay.recorded_by
       ${whereClause}
       ORDER BY pay.payment_date DESC, pay.payment_id DESC`
    )
    .all(...params);

  return {
    filters: { start_date: start_date || null, end_date: end_date || null },
    summary: {
      net_revenue: roundMoney(summaryRow.net_revenue),
      refunded_total: roundMoney(summaryRow.refunded_total),
      voided_total: roundMoney(summaryRow.voided_total),
      completed_count: summaryRow.completed_count,
      refunded_count: summaryRow.refunded_count,
      voided_count: summaryRow.voided_count,
    },
    by_method: byMethod,
    by_plan: byPlan,
    monthly_revenue: monthlyRevenue,
    payments,
  };
}

export function getSubscriptionsReport({ start_date, end_date } = {}) {
  syncExpiredSubscriptions();
  validateDateRange(start_date, end_date);
  const db = getDb();
  const warningDays = getGymSettings().expiry_warning_days;

  const conditions = [];
  const params = [];
  if (start_date) {
    conditions.push('date(s.start_date) >= date(?)');
    params.push(start_date);
  }
  if (end_date) {
    conditions.push('date(s.start_date) <= date(?)');
    params.push(end_date);
  }
  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const statsRow = db
    .prepare(
      `SELECT
         COUNT(*) AS total,
         COUNT(CASE WHEN s.status = 'Active' THEN 1 END) AS active,
         COUNT(CASE WHEN s.status = 'Active'
                     AND s.end_date >= date('now')
                     AND s.end_date <= date('now', '+' || ? || ' days') THEN 1 END) AS expiring_soon,
         COUNT(CASE WHEN s.status = 'Expired' THEN 1 END) AS expired,
         COUNT(CASE WHEN s.status = 'Cancelled' THEN 1 END) AS cancelled
       FROM subscriptions s
       ${whereClause}`
    )
    .get(warningDays, ...params);

  const planDistribution = db
    .prepare(
      `SELECT
         p.plan_id,
         p.plan_name,
         p.is_active,
         COUNT(s.subscription_id) AS total_subscriptions,
         COUNT(CASE WHEN s.status = 'Active' THEN 1 END) AS active_subscriptions,
         COALESCE(SUM((
           SELECT COALESCE(SUM(pay.amount), 0)
           FROM payments pay
           WHERE pay.subscription_id = s.subscription_id AND pay.payment_status = 'Completed'
         )), 0) AS collected_revenue
       FROM membership_plans p
       LEFT JOIN subscriptions s
         ON s.plan_id = p.plan_id
         ${conditions.length ? `AND ${conditions.join(' AND ')}` : ''}
       GROUP BY p.plan_id
       ORDER BY active_subscriptions DESC, total_subscriptions DESC`
    )
    .all(...params)
    .map((r) => ({
      ...r,
      is_active: Boolean(r.is_active),
      collected_revenue: roundMoney(r.collected_revenue),
    }));

  const expiringAndExpired = db
    .prepare(
      `SELECT
         s.subscription_id,
         s.member_id,
         m.full_name AS member_name,
         m.phone AS member_phone,
         m.email AS member_email,
         p.plan_name,
         s.start_date,
         s.end_date,
         s.status,
         CAST(julianday(s.end_date) - julianday(date('now')) AS INTEGER) AS days_remaining
       FROM subscriptions s
       JOIN members m ON m.member_id = s.member_id
       JOIN membership_plans p ON p.plan_id = s.plan_id
       WHERE (
         s.status = 'Active'
         AND s.end_date >= date('now')
         AND s.end_date <= date('now', '+' || ? || ' days')
       ) OR s.status = 'Expired'
       ORDER BY s.end_date DESC`
    )
    .all(warningDays);

  return {
    filters: { start_date: start_date || null, end_date: end_date || null },
    expiry_warning_days: warningDays,
    stats: statsRow,
    plan_distribution: planDistribution,
    expiring_and_expired: expiringAndExpired,
  };
}

export function getTrainerWorkloadReport() {
  const db = getDb();
  const trainers = db
    .prepare(
      `SELECT
         t.trainer_id,
         t.full_name,
         t.specialization,
         t.phone,
         t.status,
         COUNT(CASE WHEN ta.status = 'Active' THEN 1 END) AS active_clients,
         COUNT(ta.assignment_id) AS total_clients
       FROM trainers t
       LEFT JOIN trainer_assignments ta ON ta.trainer_id = t.trainer_id
       GROUP BY t.trainer_id
       ORDER BY active_clients DESC, t.full_name ASC`
    )
    .all();

  return { trainers };
}
