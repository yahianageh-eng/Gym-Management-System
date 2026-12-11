import { dbAll, dbGet, dialect } from '../db/connection.js';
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

export async function getRevenueReport({ start_date, end_date } = {}) {
  await syncExpiredSubscriptions();
  validateDateRange(start_date, end_date);

  const payDateCol = dialect.dateOnlySql('pay.payment_date');
  const payYmCol = dialect.yearMonthSql('pay.payment_date');

  const conditions = [];
  const params = [];

  if (start_date) {
    conditions.push(`${payDateCol} >= ?`);
    params.push(start_date);
  }
  if (end_date) {
    conditions.push(`${payDateCol} <= ?`);
    params.push(end_date);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const completedWhere = conditions.length
    ? `WHERE pay.payment_status = 'Completed' AND ${conditions.join(' AND ')}`
    : `WHERE pay.payment_status = 'Completed'`;

  const summaryRow = await dbGet(
    `SELECT
       COALESCE(SUM(CASE WHEN pay.payment_status = 'Completed' THEN pay.amount ELSE 0 END), 0) AS net_revenue,
       COALESCE(SUM(CASE WHEN pay.payment_status = 'Refunded'  THEN pay.amount ELSE 0 END), 0) AS refunded_total,
       COALESCE(SUM(CASE WHEN pay.payment_status = 'Voided'    THEN pay.amount ELSE 0 END), 0) AS voided_total,
       COUNT(CASE WHEN pay.payment_status = 'Completed' THEN 1 END) AS completed_count,
       COUNT(CASE WHEN pay.payment_status = 'Refunded'  THEN 1 END) AS refunded_count,
       COUNT(CASE WHEN pay.payment_status = 'Voided'    THEN 1 END) AS voided_count
     FROM payments pay
     ${whereClause}`,
    params
  );

  const byMethod = (
    await dbAll(
      `SELECT
         pay.payment_method,
         COUNT(*) AS payment_count,
         COALESCE(SUM(pay.amount), 0) AS total_amount
       FROM payments pay
       ${completedWhere}
       GROUP BY pay.payment_method
       ORDER BY total_amount DESC`,
      params
    )
  ).map((r) => ({
    ...r,
    payment_count: Number(r.payment_count),
    total_amount: roundMoney(r.total_amount),
  }));

  const byPlan = (
    await dbAll(
      `SELECT
         p.plan_id,
         p.plan_name,
         COUNT(pay.payment_id) AS payment_count,
         COALESCE(SUM(pay.amount), 0) AS total_amount
       FROM payments pay
       JOIN subscriptions s ON s.subscription_id = pay.subscription_id
       JOIN membership_plans p ON p.plan_id = s.plan_id
       ${completedWhere}
       GROUP BY p.plan_id, p.plan_name
       ORDER BY total_amount DESC`,
      params
    )
  ).map((r) => ({
    ...r,
    payment_count: Number(r.payment_count),
    total_amount: roundMoney(r.total_amount),
  }));

  const monthlyRevenue = (
    await dbAll(
      `SELECT
         ${payYmCol} AS month,
         COUNT(*) AS payment_count,
         COALESCE(SUM(pay.amount), 0) AS total_amount
       FROM payments pay
       ${completedWhere}
       GROUP BY ${payYmCol}
       ORDER BY month ASC`,
      params
    )
  ).map((r) => ({
    ...r,
    payment_count: Number(r.payment_count),
    total_amount: roundMoney(r.total_amount),
  }));

  const payments = await dbAll(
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
     ORDER BY pay.payment_date DESC, pay.payment_id DESC`,
    params
  );

  return {
    filters: { start_date: start_date || null, end_date: end_date || null },
    summary: {
      net_revenue: roundMoney(summaryRow.net_revenue),
      refunded_total: roundMoney(summaryRow.refunded_total),
      voided_total: roundMoney(summaryRow.voided_total),
      completed_count: Number(summaryRow.completed_count),
      refunded_count: Number(summaryRow.refunded_count),
      voided_count: Number(summaryRow.voided_count),
    },
    by_method: byMethod,
    by_plan: byPlan,
    monthly_revenue: monthlyRevenue,
    payments,
  };
}

export async function getSubscriptionsReport({ start_date, end_date } = {}) {
  await syncExpiredSubscriptions();
  validateDateRange(start_date, end_date);
  const warningDays = Number((await getGymSettings()).expiry_warning_days);
  const todaySql = dialect.todaySql();
  const datePlusDaysSql = dialect.datePlusDaysSql();

  const conditions = [];
  const params = [];
  if (start_date) {
    conditions.push('s.start_date >= ?');
    params.push(start_date);
  }
  if (end_date) {
    conditions.push('s.start_date <= ?');
    params.push(end_date);
  }
  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const statsRow = await dbGet(
    `SELECT
       COUNT(*) AS total,
       COUNT(CASE WHEN s.status = 'Active' THEN 1 END) AS active,
       COUNT(CASE WHEN s.status = 'Active'
                   AND s.end_date >= ${todaySql}
                   AND s.end_date <= ${datePlusDaysSql} THEN 1 END) AS expiring_soon,
       COUNT(CASE WHEN s.status = 'Expired' THEN 1 END) AS expired,
       COUNT(CASE WHEN s.status = 'Cancelled' THEN 1 END) AS cancelled
     FROM subscriptions s
     ${whereClause}`,
    [warningDays, ...params]
  );

  const planDistribution = (
    await dbAll(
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
       GROUP BY p.plan_id, p.plan_name, p.is_active
       ORDER BY active_subscriptions DESC, total_subscriptions DESC`,
      params
    )
  ).map((r) => ({
    ...r,
    is_active: Boolean(Number(r.is_active)),
    total_subscriptions: Number(r.total_subscriptions),
    active_subscriptions: Number(r.active_subscriptions),
    collected_revenue: roundMoney(r.collected_revenue),
  }));

  const expiringAndExpired = await dbAll(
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
       ${dialect.daysRemainingSql('s.end_date')} AS days_remaining
     FROM subscriptions s
     JOIN members m ON m.member_id = s.member_id
     JOIN membership_plans p ON p.plan_id = s.plan_id
     WHERE (
       s.status = 'Active'
       AND s.end_date >= ${todaySql}
       AND s.end_date <= ${datePlusDaysSql}
     ) OR s.status = 'Expired'
     ORDER BY s.end_date DESC`,
    [warningDays]
  );

  return {
    filters: { start_date: start_date || null, end_date: end_date || null },
    expiry_warning_days: warningDays,
    stats: {
      total: Number(statsRow.total),
      active: Number(statsRow.active),
      expiring_soon: Number(statsRow.expiring_soon),
      expired: Number(statsRow.expired),
      cancelled: Number(statsRow.cancelled),
    },
    plan_distribution: planDistribution,
    expiring_and_expired: expiringAndExpired,
  };
}

export async function getTrainerWorkloadReport() {
  const trainers = (
    await dbAll(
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
       GROUP BY t.trainer_id, t.full_name, t.specialization, t.phone, t.status
       ORDER BY active_clients DESC, t.full_name ASC`
    )
  ).map((r) => ({
    ...r,
    active_clients: Number(r.active_clients),
    total_clients: Number(r.total_clients),
  }));

  return { trainers };
}
