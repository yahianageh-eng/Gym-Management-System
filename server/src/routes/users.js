import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  listUsers,
  getUserById,
  createUser,
  updateUser,
  deactivateUser,
} from '../services/usersService.js';

const router = Router();

// All Staff User management routes are strictly Admin-only
router.use(authenticate, requireRole('Admin'));

const createUserSchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters.')
    .max(100, 'Full name is too long.'),
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters.')
    .max(30, 'Username must be at most 30 characters.')
    .regex(/^[a-zA-Z0-9_.-]+$/, 'Username may only contain letters, numbers, and _ . -'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long.')
    .max(128, 'Password is too long.'),
  role: z.enum(['Admin', 'Staff'], {
    errorMap: () => ({ message: 'Role must be Admin or Staff.' }),
  }),
});

const updateUserSchema = z.object({
  full_name: z.string().trim().min(2).max(100).optional(),
  username: z
    .string()
    .trim()
    .min(3)
    .max(30)
    .regex(/^[a-zA-Z0-9_.-]+$/, 'Username may only contain letters, numbers, and _ . -')
    .optional(),
  role: z.enum(['Admin', 'Staff']).optional(),
  is_active: z.boolean().optional(),
  password: z.string().min(8).max(128).optional(),
});

function parseId(param) {
  const id = Number(param);
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError(400, 'Invalid user ID.');
  }
  return id;
}

router.get('/', (req, res, next) => {
  try {
    const users = listUsers({
      search: req.query.search,
      role: req.query.role,
      is_active: req.query.is_active,
    });
    res.json({ users });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', (req, res, next) => {
  try {
    const user = getUserById(parseId(req.params.id));
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

router.post('/', (req, res, next) => {
  try {
    const data = createUserSchema.parse(req.body);
    const user = createUser(data);
    res.status(201).json({ user });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', (req, res, next) => {
  try {
    const data = updateUserSchema.parse(req.body);
    const user = updateUser(parseId(req.params.id), req.user.user_id, data);
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', (req, res, next) => {
  try {
    const user = deactivateUser(parseId(req.params.id), req.user.user_id);
    res.json({ message: 'Staff account deactivated.', user });
  } catch (err) {
    next(err);
  }
});

export default router;
