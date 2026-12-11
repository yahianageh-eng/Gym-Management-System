import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth.js';
import { parsePositiveInt, isValidISODate } from '../utils/helpers.js';
import {
  listSubscriptions,
  getSubscriptionById,
  createSubscription,
  renewSubscription,
  updateSubscription,
} from '../services/subscriptionsService.js';

const router = Router();
router.use(authenticate);

const isoDateField = z
  .string()
  .refine((v) => isValidISODate(v), 'Invalid date format (YYYY-MM-DD).');

const inlinePaymentSchema = z
  .object({
    amount: z.coerce.number().positive('Payment amount must be greater than zero.'),
    payment_method: z.enum(['Cash', 'Card', 'Bank Transfer']),
    payment_date: z.string().trim().optional(),
    reference_number: z.string().trim().max(100).nullable().optional(),
    notes: z.string().trim().max(255).nullable().optional(),
  })
  .optional();

const createSubscriptionSchema = z.object({
  member_id: z.coerce.number().int().positive('Valid member_id is required.'),
  plan_id: z.coerce.number().int().positive('Valid plan_id is required.'),
  start_date: isoDateField.optional(),
  replace_active: z.boolean().optional(),
  payment: inlinePaymentSchema,
});

const renewSubscriptionSchema = z.object({
  plan_id: z.coerce.number().int().positive().optional(),
  start_date: isoDateField.optional(),
  payment: inlinePaymentSchema,
});

const updateSubscriptionSchema = z.object({
  status: z.enum(['Active', 'Expired', 'Cancelled']).optional(),
  end_date: isoDateField.optional(),
});

router.get('/', async (req, res, next) => {
  try {
    const subscriptions = await listSubscriptions({
      search: req.query.search,
      status: req.query.status,
      plan_id: req.query.plan_id,
      member_id: req.query.member_id,
    });
    res.json({ subscriptions });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'subscription ID');
    const detail = await getSubscriptionById(id);
    res.json(detail);
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const data = createSubscriptionSchema.parse(req.body);
    const result = await createSubscription(data, req.user.user_id);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/renew', async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'subscription ID');
    const data = renewSubscriptionSchema.parse(req.body);
    const result = await renewSubscription(id, data, req.user.user_id);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'subscription ID');
    const data = updateSubscriptionSchema.parse(req.body);
    const result = await updateSubscription(id, data, req.user);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/cancel', async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'subscription ID');
    const result = await updateSubscription(id, { status: 'Cancelled' }, req.user);
    res.json({ message: 'Subscription cancelled.', ...result });
  } catch (err) {
    next(err);
  }
});

export default router;
