import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';
import {
  getGymSettings,
  updateGymSettings,
} from '../services/settingsService.js';

const router = Router();

const updateSettingsSchema = z.object({
  gym_name: z
    .string()
    .trim()
    .min(2, 'Gym name must be at least 2 characters.')
    .max(100, 'Gym name must be at most 100 characters.'),
  gym_phone: z.string().trim().max(30, 'Phone is too long.').nullable().optional(),
  gym_address: z.string().trim().max(255, 'Address is too long.').nullable().optional(),
  currency_symbol: z
    .string()
    .trim()
    .min(1, 'Currency symbol is required.')
    .max(10, 'Currency symbol is too long.'),
  expiry_warning_days: z.coerce
    .number()
    .int('Expiry warning days must be a whole number.')
    .min(1, 'Expiry warning days must be at least 1.')
    .max(90, 'Expiry warning days must be at most 90.'),
});

// Both Admin and Staff can read settings (used for Gym Name, Currency, Alerts)
router.get('/', authenticate, (_req, res, next) => {
  try {
    const settings = getGymSettings();
    res.json({ settings });
  } catch (err) {
    next(err);
  }
});

// Only Admin can modify gym settings
router.put('/', authenticate, requireRole('Admin'), (req, res, next) => {
  try {
    const data = updateSettingsSchema.parse(req.body);
    const settings = updateGymSettings(data);
    res.json({ settings });
  } catch (err) {
    next(err);
  }
});

export default router;
