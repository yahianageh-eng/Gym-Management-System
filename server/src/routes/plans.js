import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';
import { parsePositiveInt } from '../utils/helpers.js';
import {
  listPlans,
  getPlanById,
  createPlan,
  updatePlan,
  deleteOrDeactivatePlan,
} from '../services/plansService.js';

const router = Router();
router.use(authenticate);

const createPlanSchema = z.object({
  plan_name: z
    .string()
    .trim()
    .min(2, 'Plan name must be at least 2 characters.')
    .max(100),
  description: z.string().trim().max(500).nullable().optional(),
  duration_days: z.coerce
    .number()
    .int('Duration must be a whole number of days.')
    .min(1, 'Duration must be at least 1 day.')
    .max(3650, 'Duration is too long.'),
  price: z.coerce
    .number()
    .min(0, 'Price cannot be negative.')
    .max(1000000, 'Price exceeds allowed maximum.'),
});

const updatePlanSchema = createPlanSchema.partial().extend({
  is_active: z.boolean().optional(),
});

// Staff & Admin can read plans
router.get('/', (req, res, next) => {
  try {
    const plans = listPlans({
      search: req.query.search,
      is_active: req.query.is_active,
    });
    res.json({ plans });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', (req, res, next) => {
  try {
    const plan = getPlanById(parsePositiveInt(req.params.id, 'plan ID'));
    res.json({ plan });
  } catch (err) {
    next(err);
  }
});

// Admin only for creating, updating, and deactivating/deleting plans
router.post('/', requireRole('Admin'), (req, res, next) => {
  try {
    const data = createPlanSchema.parse(req.body);
    const plan = createPlan(data);
    res.status(201).json({ plan });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requireRole('Admin'), (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'plan ID');
    const data = updatePlanSchema.parse(req.body);
    const plan = updatePlan(id, data);
    res.json({ plan });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireRole('Admin'), (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'plan ID');
    const hard = req.query.hard === 'true';
    const result = deleteOrDeactivatePlan(id, { hard });
    res.json({
      message: result.deleted
        ? 'Membership plan deleted.'
        : 'Membership plan deactivated.',
      ...result,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
