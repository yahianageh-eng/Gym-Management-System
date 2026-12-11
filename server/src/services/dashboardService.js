import { dbAll, dbGet, dialect } from '../db/connection.js';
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

export async function getDashboardData() {
  await syncExpiredSubscriptions();
  const settings = await getGymSettings();
  const warningDays = Number(settings.expiry_warning_days);
  const todaySql = dialect.todaySql();
  const datePlusDaysSql = dialect.datePlusDaysSql();
  const payDateCol = dialect.dateOnlySql('payment_date');
  const payYmCol = dialect.yearMonthSql('payment_date');
  const currentYmSql = dialect.currentYearMonthSql();

  const totalMembers = Number(
    (await dbGet('SELECT COUNT(*) AS cnt FROM members')).cnt
  );
  const activeMembers = Number(
    (await dbGet(`SELECT COUNT(*) AS cnt FROM members WHERE status = 'Active'`)).cnt
  );
  const activeSubscriptions = Number(
    (await dbGet(`SELECT COUNT(*) AS cnt FROM subscriptions WHERE status = 'Active'`))
      .cnt
  );
  const expiredSubscriptions = Number(
    (await dbGet(`SELECT COUNT(*) AS cnt FROM subscriptions WHERE status = 'Expired'`))
      .cnt
  );
  const expiringSoonCount = Number(
    (
      await dbGet(
        `SELECT COUNT(*) AS cnt
         FROM subscriptions
         WHERE status = 'Active'
           AND end_date >= ${todaySql}
           AND end_date <= ${datePlusDaysSql}`,
        [warningDays]
      )
    ).cnt
  );

  const totalRevenue = roundMoney(
    (
      await dbGet(
        `SELECT COALESCE(SUM(amount), 0) AS total
         FROM payments
         WHERE payment_status = 'Completed'`
      )
    ).total
  );

  const monthlyRevenue = roundMoney(
    (
      await dbGet(
        `SELECT COALESCE(SUM(amount), 0) AS total
         FROM payments
         WHERE payment_status = 'Completed'
           AND ${payYmCol} = ${currentYmSql}`
      )
    ).total
  );

  const paymentsTodayCount = Number(
    (
      await dbGet(
        `SELECT COUNT(*) AS cnt
         FROM payments
         WHERE payment_status = 'Completed'
           AND ${payDateCol} = ${todaySql}`
      )
    ).cnt
  );

  const months = getLastSixMonthsKeys();
  const firstMonthStart = `${months[0].month}-01`;
  const rawMonthly = await dbAll(
    `SELECT ${payYmCol} AS ym, COALESCE(SUM(amount), 0) AS revenue
     FROM payments
     WHERE payment_status = 'Completed'
       AND ${payDateCol} >= ?
     GROUP BY ${payYmCol}`,
    [firstMonthStart]
  );

  const revenueMap = new Map(rawMonthly.map((r) => [r.ym, roundMoney(r.revenue)]));
  const monthlyRevenueSeries = months.map((m) => ({
    month: m.month,
    label: m.label,
    revenue: revenueMap.get(m.month) || 0,
  }));

  const planDistribution = (
    await dbAll(
      `SELECT
         p.plan_id,
         p.plan_name,
         COUNT(s.subscription_id) AS active_count
       FROM membership_plans p
       LEFT JOIN subscriptions s
         ON s.plan_id = p.plan_id AND s.status = 'Active'
       WHERE p.is_active = 1 OR s.subscription_id IS NOT NULL
       GROUP BY p.plan_id, p.plan_name, p.is_active
       ORDER BY active_count DESC, p.plan_name ASC`
    )
  ).map((r) => ({ ...r, active_count: Number(r.active_count) }));

  const expiringSoon = await dbAll(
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
       ${dialect.daysRemainingSql('s.end_date')} AS days_remaining
     FROM subscriptions s
     JOIN members m ON m.member_id = s.member_id
     JOIN membership_plans p ON p.plan_id = s.plan_id
     WHERE (
       s.status = 'Active'
       AND s.end_date >= ${todaySql}
       AND s.end_date <= ${datePlusDaysSql}
     ) OR (
       s.status = 'Expired'
       AND m.status = 'Active'
       AND NOT EXISTS (
         SELECT 1 FROM subscriptions s2
         WHERE s2.member_id = s.member_id AND s2.status = 'Active'
       )
     )
     ORDER BY s.end_date ASC
     LIMIT 8`,
    [warningDays]
  );

  const recentPayments = await dbAll(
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
  );

  const recentMembers = await dbAll(
    `SELECT member_id, full_name, phone, email, join_date, status
     FROM members
     ORDER BY member_id DESC
     LIMIT 5`
  );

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
