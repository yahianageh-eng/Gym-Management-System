import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth.js';
import {
  loginUser,
  logoutUser,
  changeOwnPassword,
} from '../services/authService.js';

const router = Router();

const loginSchema = z.object({
  username: z.string().trim().min(1, 'Username is required.'),
  password: z.string().min(1, 'Password is required.'),
});

const changePasswordSchema = z.object({
  current_password: z.string().min(1, 'Current password is required.'),
  new_password: z
    .string()
    .min(8, 'New password must be at least 8 characters long.')
    .max(128, 'New password is too long.'),
});

router.post('/login', async (req, res, next) => {
  try {
    const data = loginSchema.parse(req.body);
    const result = await loginUser(data);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/logout', authenticate, (req, res, next) => {
  try {
    const result = logoutUser(req.authToken, req.authTokenExp);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/me', authenticate, (req, res) => {
  res.json({ user: req.user });
});

router.put('/change-password', authenticate, async (req, res, next) => {
  try {
    const data = changePasswordSchema.parse(req.body);
    const result = await changeOwnPassword(req.user.user_id, data);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
