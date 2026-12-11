import { dbRun, dialect } from './connection.js';

/**
 * Automatically transitions overdue Active subscriptions to Expired
 * whenever dashboard, subscription, or report endpoints read data.
 */
export async function syncExpiredSubscriptions() {
  const result = await dbRun(
    `UPDATE subscriptions
     SET status = 'Expired', updated_at = CURRENT_TIMESTAMP
     WHERE status = 'Active' AND end_date < ${dialect.todaySql()}`
  );
  return result.changes;
}
