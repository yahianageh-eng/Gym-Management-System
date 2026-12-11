import { dbAll, dbGet, dbInsert, dbRun, dialect } from '../db/connection.js';
import { syncExpiredSubscriptions } from '../db/expirySync.js';
import { AppError } from '../middleware/errorHandler.js';
import { roundMoney } from '../utils/helpers.js';

function formatPlan(row) {
  return {
    plan_id: row.plan_id,
    plan_name: row.plan_name,
    description: row.description,
    duration_days: Number(row.duration_days),
    price: roundMoney(row.price),
    is_active: Boolean(Number(row.is_active)),
    active_subscribers: Number(row.active_subscribers ?? 0),
    total_subscriptions: Number(row.total_subscriptions ?? 0),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export async function listPlans({ search, is_active } = {}) {
  await syncExpiredSubscriptions();
  const conditions = [];
  const params = [];
  const like = dialect.like();

  if (search && search.trim()) {
    conditions.push(`(p.plan_name ${like} ? OR p.description ${like} ?)`);
    const pattern = `%${search.trim()}%`;
    params.push(pattern, pattern);
  }
  if (is_active !== undefined && is_active !== '') {
    const flag = is_active === 'true' || is_active === '1' || is_active === true ? 1 : 0;
    conditions.push('p.is_active = ?');
    params.push(flag);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await dbAll(
    `SELECT
       p.*,
       COUNT(CASE WHEN s.status = 'Active' THEN 1 END) AS active_subscribers,
       COUNT(s.subscription_id) AS total_subscriptions
     FROM membership_plans p
     LEFT JOIN subscriptions s ON s.plan_id = p.plan_id
     ${whereClause}
     GROUP BY p.plan_id
     ORDER BY p.is_active DESC, p.price ASC`,
    params
  );

  return rows.map(formatPlan);
}

export async function getPlanById(planId) {
  await syncExpiredSubscriptions();
  const row = await dbGet(
    `SELECT
       p.*,
       COUNT(CASE WHEN s.status = 'Active' THEN 1 END) AS active_subscribers,
       COUNT(s.subscription_id) AS total_subscriptions
     FROM membership_plans p
     LEFT JOIN subscriptions s ON s.plan_id = p.plan_id
     WHERE p.plan_id = ?
     GROUP BY p.plan_id`,
    [planId]
  );

  if (!row) {
    throw new AppError(404, 'Membership plan not found.');
  }
  return formatPlan(row);
}

export async function createPlan({ plan_name, description, duration_days, price }) {
  const normalizedName = plan_name.trim();

  const dup = await dbGet(
    'SELECT plan_id FROM membership_plans WHERE lower(plan_name) = lower(?)',
    [normalizedName]
  );
  if (dup) {
    throw new AppError(409, 'A membership plan with this name already exists.');
  }

  const newId = await dbInsert(
    `INSERT INTO membership_plans (plan_name, description, duration_days, price, is_active)
     VALUES (?, ?, ?, ?, 1)`,
    [
      normalizedName,
      description ? description.trim() : null,
      duration_days,
      roundMoney(price),
    ],
    'plan_id'
  );

  return getPlanById(newId);
}

export async function updatePlan(planId, data) {
  const existing = await dbGet(
    'SELECT * FROM membership_plans WHERE plan_id = ?',
    [planId]
  );

  if (!existing) {
    throw new AppError(404, 'Membership plan not found.');
  }

  const nextName =
    data.plan_name !== undefined ? data.plan_name.trim() : existing.plan_name;
  if (nextName.toLowerCase() !== existing.plan_name.toLowerCase()) {
    const dup = await dbGet(
      'SELECT plan_id FROM membership_plans WHERE lower(plan_name) = lower(?) AND plan_id != ?',
      [nextName, planId]
    );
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
    data.is_active !== undefined ? (data.is_active ? 1 : 0) : Number(existing.is_active);

  await dbRun(
    `UPDATE membership_plans
     SET plan_name = ?,
         description = ?,
         duration_days = ?,
         price = ?,
         is_active = ?,
         updated_at = CURRENT_TIMESTAMP
     WHERE plan_id = ?`,
    [nextName, nextDesc, nextDuration, nextPrice, nextActive, planId]
  );

  return getPlanById(planId);
}

export async function deleteOrDeactivatePlan(planId, { hard = false } = {}) {
  const existing = await dbGet(
    'SELECT plan_id FROM membership_plans WHERE plan_id = ?',
    [planId]
  );

  if (!existing) {
    throw new AppError(404, 'Membership plan not found.');
  }

  const linked = await dbGet(
    'SELECT COUNT(*) AS cnt FROM subscriptions WHERE plan_id = ?',
    [planId]
  );

  if (hard) {
    if (Number(linked.cnt) > 0) {
      throw new AppError(
        409,
        'Cannot delete a membership plan linked to existing subscriptions. Deactivate it instead.'
      );
    }
    await dbRun('DELETE FROM membership_plans WHERE plan_id = ?', [planId]);
    return { deleted: true, plan_id: planId };
  }

  const plan = await updatePlan(planId, { is_active: false });
  return { deleted: false, deactivated: true, plan };
}
