import { dbGet, dbRun } from '../db/connection.js';
import { AppError } from '../middleware/errorHandler.js';

export async function getGymSettings() {
  const row = await dbGet(
    `SELECT setting_id, gym_name, gym_phone, gym_address, currency_symbol, expiry_warning_days, updated_at
     FROM gym_settings
     WHERE setting_id = 1`
  );

  if (!row) {
    throw new AppError(404, 'Gym settings record not found.');
  }

  return row;
}

export async function updateGymSettings({
  gym_name,
  gym_phone,
  gym_address,
  currency_symbol,
  expiry_warning_days,
}) {
  await dbRun(
    `UPDATE gym_settings
     SET gym_name = ?,
         gym_phone = ?,
         gym_address = ?,
         currency_symbol = ?,
         expiry_warning_days = ?,
         updated_at = CURRENT_TIMESTAMP
     WHERE setting_id = 1`,
    [
      gym_name.trim(),
      gym_phone ? gym_phone.trim() : null,
      gym_address ? gym_address.trim() : null,
      currency_symbol.trim(),
      expiry_warning_days,
    ]
  );

  return getGymSettings();
}
