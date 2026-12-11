import { getDb } from './connection.js';

/**
 * Automatically transitions overdue Active subscriptions to Expired
 * whenever dashboard, subscription, or report endpoints read data.
 */
export function syncExpiredSubscriptions() {
  const db = getDb();
  const result = db
    .prepare(
      `UPDATE subscriptions
       SET status = 'Expired', updated_at = CURRENT_TIMESTAMP
       WHERE status = 'Active' AND end_date < date('now')`
    )
    .run();
  return result.changes;
}
