import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';
import { parsePositiveInt, isValidISODate } from '../utils/helpers.js';
import {
  listTrainers,
  getTrainerDetail,
  createTrainer,
  updateTrainer,
  deactivateTrainer,
  listAssignments,
  assignTrainer,
  endTrainerAssignment,
} from '../services/trainersService.js';

const router = Router();
router.use(authenticate);

const isoDateOptional = z
  .string()
  .refine((v) => isValidISODate(v), 'Invalid date format (YYYY-MM-DD).')
  .optional();

const createTrainerSchema = z.object({
  full_name: z.string().trim().min(2, 'Full name is required.').max(100),
  phone: z.string().trim().min(6, 'Phone number is required.').max(20),
  email: z
    .union([z.string().trim().email('Invalid email address.').max(100), z.literal('')])
    .nullable()
    .optional()
    .transform((v) => (v === '' ? null : v)),
  specialization: z.string().trim().min(2, 'Specialization is required.').max(100),
  hire_date: isoDateOptional,
});

const updateTrainerSchema = createTrainerSchema.partial().extend({
  status: z.enum(['Active', 'Inactive']).optional(),
});

const assignTrainerSchema = z.object({
  member_id: z.coerce.number().int().positive('Valid member_id is required.'),
  trainer_id: z.coerce.number().int().positive('Valid trainer_id is required.'),
  start_date: isoDateOptional,
  notes: z.string().trim().max(255).nullable().optional(),
  replace_existing: z.boolean().optional(),
});

const endAssignmentSchema = z.object({
  end_date: isoDateOptional,
  notes: z.string().trim().max(255).nullable().optional(),
});

// Assignments endpoints registered before /:id
router.get('/assignments', (req, res, next) => {
  try {
    const assignments = listAssignments({
      status: req.query.status,
      trainer_id: req.query.trainer_id,
      member_id: req.query.member_id,
    });
    res.json({ assignments });
  } catch (err) {
    next(err);
  }
});

router.post('/assignments', (req, res, next) => {
  try {
    const data = assignTrainerSchema.parse(req.body);
    const assignment = assignTrainer(data);
    res.status(201).json({ assignment });
  } catch (err) {
    next(err);
  }
});

router.patch('/assignments/:assignmentId/end', (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.assignmentId, 'assignment ID');
    const data = endAssignmentSchema.parse(req.body || {});
    const assignment = endTrainerAssignment(id, data);
    res.json({ message: 'Trainer assignment ended.', assignment });
  } catch (err) {
    next(err);
  }
});

// Trainers read endpoints (Staff & Admin)
router.get('/', (req, res, next) => {
  try {
    const trainers = listTrainers({
      search: req.query.search,
      status: req.query.status,
    });
    res.json({ trainers });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'trainer ID');
    const detail = getTrainerDetail(id);
    res.json(detail);
  } catch (err) {
    next(err);
  }
});

// Trainers write endpoints (Admin only)
router.post('/', requireRole('Admin'), (req, res, next) => {
  try {
    const data = createTrainerSchema.parse(req.body);
    const trainer = createTrainer(data);
    res.status(201).json({ trainer });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requireRole('Admin'), (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'trainer ID');
    const data = updateTrainerSchema.parse(req.body);
    const trainer = updateTrainer(id, data);
    res.json({ trainer });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireRole('Admin'), (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'trainer ID');
    const trainer = deactivateTrainer(id);
    res.json({ message: 'Trainer deactivated.', trainer });
  } catch (err) {
    next(err);
  }
});

export default router;
