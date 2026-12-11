import { getDb } from '../db/connection.js';
import { syncExpiredSubscriptions } from '../db/expirySync.js';
import { roundMoney } from '../utils/helpers.js';
import { getGymSettings } from './settingsService.js';

function getLastSixMonthsKeys() {
  const keys = [];
  const now = new Date();
  for (let i = 5; i >= 0; i -= 1) {
    const dt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const ym = dt.toISOString().slice(0, 7);
    const label = dt.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
    keys.push({ month: ym, label });
  }
  return keys;
}

export function getDashboardData() {
  syncExpiredSubscriptions();
  const db = getDb();
  const settings = getGymSettings();
  const warningDays = settings.expiry_warning_days;

  const totalMembers = db.prepare('SELECT COUNT(*) AS cnt FROM members').get().cnt;
  const activeMembers = db
    .prepare(`SELECT COUNT(*) AS cnt FROM members WHERE status = 'Active'`)
    .get().cnt;

  const activeSubscriptions = db
    .prepare(`SELECT COUNT(*) AS cnt FROM subscriptions WHERE status = 'Active'`)
    .get().cnt;

  const expiredSubscriptions = db
    .prepare(`SELECT COUNT(*) AS cnt FROM subscriptions WHERE status = 'Expired'`)
    .get().cnt;

  const expiringSoonCount = db
    .prepare(
      `SELECT COUNT(*) AS cnt
       FROM subscriptions
       WHERE status = 'Active'
         AND end_date >= date('now')
         AND end_date <= date('now', '+' || ? || ' days')`
    )
    .get(warningDays).cnt;

  // Revenue strictly counts Completed payments only
  const totalRevenue = roundMoney(
    db
      .prepare(
        `SELECT COALESCE(SUM(amount), 0) AS total
         FROM payments
         WHERE payment_status = 'Completed'`
      )
      .get().total
  );

  const monthlyRevenue = roundMoney(
    db
      .prepare(
        `SELECT COALESCE(SUM(amount), 0) AS total
         FROM payments
         WHERE payment_status = 'Completed'
           AND strftime('%Y-%m', payment_date) = strftime('%Y-%m', 'now')`
      )
      .get().total
  );

  const paymentsTodayCount = db
    .prepare(
      `SELECT COUNT(*) AS cnt
       FROM payments
       WHERE payment_status = 'Completed'
         AND date(payment_date) = date('now')`
    )
    .get().cnt;

  // Last 6 months revenue series
  const months = getLastSixMonthsKeys();
  const firstMonthStart = `${months[0].month}-01`;
  const rawMonthly = db
    .prepare(
      `SELECT strftime('%Y-%m', payment_date) AS ym, COALESCE(SUM(amount), 0) AS revenue
       FROM payments
       WHERE payment_status = 'Completed'
         AND date(payment_date) >= date(?)
       GROUP BY ym`
    )
    .all(firstMonthStart);

  const revenueMap = new Map(rawMonthly.map((r) => [r.ym, roundMoney(r.revenue)]));
  const monthlyRevenueSeries = months.map((m) => ({
    month: m.month,
    label: m.label,
    revenue: revenueMap.get(m.month) || 0,
  }));

  // Active subscriptions by plan
  const planDistribution = db
    .prepare(
      `SELECT
         p.plan_id,
         p.plan_name,
         COUNT(s.subscription_id) AS active_count
       FROM membership_plans p
       LEFT JOIN subscriptions s
         ON s.plan_id = p.plan_id AND s.status = 'Active'
       WHERE p.is_active = 1 OR s.subscription_id IS NOT NULL
       GROUP BY p.plan_id
       HAVING active_count > 0 OR p.is_active = 1
       ORDER BY active_count DESC, p.plan_name ASC`
    )
    .all();

  // Expiring soon + recently expired (actionable table)
  const expiringSoon = db
    .prepare(
      `SELECT
         s.subscription_id,
         s.member_id,
         m.full_name AS member_name,
         m.phone AS member_phone,
         s.plan_id,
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
       ) OR (
         s.status = 'Expired'
         AND m.status = 'Active'
         AND NOT EXISTS (
           SELECT 1 FROM subscriptions s2
           WHERE s2.member_id = s.member_id AND s2.status = 'Active'
         )
       )
       ORDER BY s.end_date ASC
       LIMIT 8`
    )
    .all(warningDays);

  const recentPayments = db
    .prepare(
      `SELECT
         pay.payment_id,
         pay.subscription_id,
         m.full_name AS member_name,
         p.plan_name,
         pay.amount,
         pay.payment_date,
         pay.payment_method,
         pay.payment_status
       FROM payments pay
       JOIN subscriptions s ON s.subscription_id = pay.subscription_id
       JOIN members m ON m.member_id = s.member_id
       JOIN membership_plans p ON p.plan_id = s.plan_id
       ORDER BY pay.payment_date DESC, pay.payment_id DESC
       LIMIT 5`
    )
    .all();

  const recentMembers = db
    .prepare(
      `SELECT member_id, full_name, phone, email, join_date, status
       FROM members
       ORDER BY member_id DESC
       LIMIT 5`
    )
    .all();

  return {
    kpis: {
      total_members: totalMembers,
      active_members: activeMembers,
      active_subscriptions: activeSubscriptions,
      expired_subscriptions: expiredSubscriptions,
      expiring_soon_count: expiringSoonCount,
      total_revenue: totalRevenue,
      monthly_revenue: monthlyRevenue,
      payments_today_count: paymentsTodayCount,
    },
    expiry_warning_days: warningDays,
    currency_symbol: settings.currency_symbol,
    monthly_revenue_series: monthlyRevenueSeries,
    plan_distribution: planDistribution,
    expiring_soon: expiringSoon,
    recent_payments: recentPayments,
    recent_members: recentMembers,
  };
}
