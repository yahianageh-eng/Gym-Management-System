import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';
import { parsePositiveInt } from '../utils/helpers.js';
import {
  listPayments,
  getPaymentReceipt,
  recordPayment,
  updatePaymentStatus,
} from '../services/paymentsService.js';

const router = Router();
router.use(authenticate);

const recordPaymentSchema = z.object({
  subscription_id: z.coerce.number().int().positive('Valid subscription_id is required.'),
  amount: z.coerce
    .number()
    .positive('Payment amount must be greater than zero.')
    .max(1000000, 'Payment amount exceeds maximum.'),
  payment_method: z.enum(['Cash', 'Card', 'Bank Transfer']),
  payment_date: z.string().trim().optional(),
  reference_number: z.string().trim().max(100).nullable().optional(),
  notes: z.string().trim().max(255).nullable().optional(),
});

const updateStatusSchema = z.object({
  payment_status: z.enum(['Refunded', 'Voided']),
  notes: z
    .string()
    .trim()
    .min(3, 'A brief reason is required when refunding or voiding a payment.')
    .max(255),
});

router.get('/', (req, res, next) => {
  try {
    const result = listPayments({
      search: req.query.search,
      payment_method: req.query.payment_method,
      payment_status: req.query.payment_status,
      subscription_id: req.query.subscription_id,
      member_id: req.query.member_id,
      start_date: req.query.start_date,
      end_date: req.query.end_date,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/:id/receipt', (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'payment ID');
    const result = getPaymentReceipt(id);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/', (req, res, next) => {
  try {
    const data = recordPaymentSchema.parse(req.body);
    const result = recordPayment(data, req.user.user_id);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

// Admin only: Refund or Void a payment (never hard-delete)
router.patch('/:id/status', requireRole('Admin'), (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'payment ID');
    const data = updateStatusSchema.parse(req.body);
    const result = updatePaymentStatus(id, data);
    res.json({ message: `Payment marked as ${data.payment_status}.`, ...result });
  } catch (err) {
    next(err);
  }
});

export default router;
