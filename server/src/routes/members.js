import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth.js';
import { parsePositiveInt, isValidISODate } from '../utils/helpers.js';
import {
  listMembers,
  getMemberDetail,
  createMember,
  updateMember,
  deactivateMember,
} from '../services/membersService.js';

const router = Router();
router.use(authenticate);

const isoDateOptional = z
  .string()
  .refine((v) => isValidISODate(v), 'Invalid date format (YYYY-MM-DD).')
  .nullable()
  .optional();

const createMemberSchema = z.object({
  full_name: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(100),
  gender: z.enum(['Male', 'Female', 'Other']).nullable().optional(),
  date_of_birth: isoDateOptional,
  phone: z
    .string()
    .trim()
    .min(6, 'Phone number is too short.')
    .max(20, 'Phone number is too long.'),
  email: z
    .union([z.string().trim().email('Invalid email address.').max(100), z.literal('')])
    .nullable()
    .optional()
    .transform((v) => (v === '' ? null : v)),
  address: z.string().trim().max(255).nullable().optional(),
  emergency_contact: z
    .string()
    .trim()
    .min(2, 'Emergency contact is required.')
    .max(100),
  join_date: isoDateOptional,
});

const updateMemberSchema = createMemberSchema.partial().extend({
  status: z.enum(['Active', 'Inactive']).optional(),
});

router.get('/', async (req, res, next) => {
  try {
    const members = await listMembers({
      search: req.query.search,
      status: req.query.status,
    });
    res.json({ members });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const detail = await getMemberDetail(parsePositiveInt(req.params.id, 'member ID'));
    res.json(detail);
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const data = createMemberSchema.parse(req.body);
    const member = await createMember(data);
    res.status(201).json({ member });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'member ID');
    const data = updateMemberSchema.parse(req.body);
    const member = await updateMember(id, data);
    res.json({ member });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'member ID');
    const member = await deactivateMember(id);
    res.json({ message: 'Member deactivated.', member });
  } catch (err) {
    next(err);
  }
});

export default router;
