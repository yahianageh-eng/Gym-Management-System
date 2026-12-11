import { getDb } from '../db/connection.js';
import { AppError } from '../middleware/errorHandler.js';

export function getGymSettings() {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT setting_id, gym_name, gym_phone, gym_address, currency_symbol, expiry_warning_days, updated_at
       FROM gym_settings
       WHERE setting_id = 1`
    )
    .get();

  if (!row) {
    throw new AppError(404, 'Gym settings record not found.');
  }

  return row;
}

export function updateGymSettings({
  gym_name,
  gym_phone,
  gym_address,
  currency_symbol,
  expiry_warning_days,
}) {
  const db = getDb();
  db.prepare(
    `UPDATE gym_settings
     SET gym_name = ?,
         gym_phone = ?,
         gym_address = ?,
         currency_symbol = ?,
         expiry_warning_days = ?,
         updated_at = CURRENT_TIMESTAMP
     WHERE setting_id = 1`
  ).run(
    gym_name.trim(),
    gym_phone ? gym_phone.trim() : null,
    gym_address ? gym_address.trim() : null,
    currency_symbol.trim(),
    expiry_warning_days
  );

  return getGymSettings();
}
