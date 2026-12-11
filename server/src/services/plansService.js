import { getDb } from '../db/connection.js';
import { syncExpiredSubscriptions } from '../db/expirySync.js';
import { AppError } from '../middleware/errorHandler.js';
import { roundMoney } from '../utils/helpers.js';

function formatPlan(row) {
  return {
    plan_id: row.plan_id,
    plan_name: row.plan_name,
    description: row.description,
    duration_days: row.duration_days,
    price: roundMoney(row.price),
    is_active: Boolean(row.is_active),
    active_subscribers: row.active_subscribers ?? 0,
    total_subscriptions: row.total_subscriptions ?? 0,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function listPlans({ search, is_active } = {}) {
  syncExpiredSubscriptions();
  const db = getDb();
  const conditions = [];
  const params = [];

  if (search && search.trim()) {
    conditions.push('(p.plan_name LIKE ? OR p.description LIKE ?)');
    const pattern = `%${search.trim()}%`;
    params.push(pattern, pattern);
  }
  if (is_active !== undefined && is_active !== '') {
    const flag = is_active === 'true' || is_active === '1' || is_active === true ? 1 : 0;
    conditions.push('p.is_active = ?');
    params.push(flag);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db
    .prepare(
      `SELECT
         p.*,
         COUNT(CASE WHEN s.status = 'Active' THEN 1 END) AS active_subscribers,
         COUNT(s.subscription_id) AS total_subscriptions
       FROM membership_plans p
       LEFT JOIN subscriptions s ON s.plan_id = p.plan_id
       ${whereClause}
       GROUP BY p.plan_id
       ORDER BY p.is_active DESC, p.price ASC`
    )
    .all(...params);

  return rows.map(formatPlan);
}

export function getPlanById(planId) {
  syncExpiredSubscriptions();
  const db = getDb();
  const row = db
    .prepare(
      `SELECT
         p.*,
         COUNT(CASE WHEN s.status = 'Active' THEN 1 END) AS active_subscribers,
         COUNT(s.subscription_id) AS total_subscriptions
       FROM membership_plans p
       LEFT JOIN subscriptions s ON s.plan_id = p.plan_id
       WHERE p.plan_id = ?
       GROUP BY p.plan_id`
    )
    .get(planId);

  if (!row) {
    throw new AppError(404, 'Membership plan not found.');
  }
  return formatPlan(row);
}

export function createPlan({ plan_name, description, duration_days, price }) {
  const db = getDb();
  const normalizedName = plan_name.trim();

  const dup = db
    .prepare('SELECT plan_id FROM membership_plans WHERE lower(plan_name) = lower(?)')
    .get(normalizedName);
  if (dup) {
    throw new AppError(409, 'A membership plan with this name already exists.');
  }

  const result = db
    .prepare(
      `INSERT INTO membership_plans (plan_name, description, duration_days, price, is_active)
       VALUES (?, ?, ?, ?, 1)`
    )
    .run(
      normalizedName,
      description ? description.trim() : null,
      duration_days,
      roundMoney(price)
    );

  return getPlanById(Number(result.lastInsertRowid));
}

export function updatePlan(planId, data) {
  const db = getDb();
  const existing = db
    .prepare('SELECT * FROM membership_plans WHERE plan_id = ?')
    .get(planId);

  if (!existing) {
    throw new AppError(404, 'Membership plan not found.');
  }

  const nextName =
    data.plan_name !== undefined ? data.plan_name.trim() : existing.plan_name;
  if (nextName.toLowerCase() !== existing.plan_name.toLowerCase()) {
    const dup = db
      .prepare(
        'SELECT plan_id FROM membership_plans WHERE lower(plan_name) = lower(?) AND plan_id != ?'
      )
      .get(nextName, planId);
    if (dup) {
      throw new AppError(409, 'A membership plan with this name already exists.');
    }
  }

  const nextDesc =
    data.description !== undefined
      ? data.description
        ? data.description.trim()
        : null
      : existing.description;
  const nextDuration =
    data.duration_days !== undefined ? data.duration_days : existing.duration_days;
  const nextPrice =
    data.price !== undefined ? roundMoney(data.price) : existing.price;
  const nextActive =
    data.is_active !== undefined ? (data.is_active ? 1 : 0) : existing.is_active;

  db.prepare(
    `UPDATE membership_plans
     SET plan_name = ?,
         description = ?,
         duration_days = ?,
         price = ?,
         is_active = ?,
         updated_at = CURRENT_TIMESTAMP
     WHERE plan_id = ?`
  ).run(nextName, nextDesc, nextDuration, nextPrice, nextActive, planId);

  return getPlanById(planId);
}

/**
 * Soft-deactivates a plan if it has linked subscriptions (protecting ON DELETE RESTRICT
 * and historical records), or deactivates it cleanly for archival.
 * If `hard=true` is requested on a plan with linked subscriptions, rejects with 409.
 */
export function deleteOrDeactivatePlan(planId, { hard = false } = {}) {
  const db = getDb();
  const existing = db
    .prepare('SELECT plan_id FROM membership_plans WHERE plan_id = ?')
    .get(planId);

  if (!existing) {
    throw new AppError(404, 'Membership plan not found.');
  }

  const linkedCount = db
    .prepare('SELECT COUNT(*) AS cnt FROM subscriptions WHERE plan_id = ?')
    .get(planId).cnt;

  if (hard) {
    if (linkedCount > 0) {
      throw new AppError(
        409,
        'Cannot delete a membership plan linked to existing subscriptions. Deactivate it instead.'
      );
    }
    db.prepare('DELETE FROM membership_plans WHERE plan_id = ?').run(planId);
    return { deleted: true, plan_id: planId };
  }

  const plan = updatePlan(planId, { is_active: false });
  return { deleted: false, deactivated: true, plan };
}
