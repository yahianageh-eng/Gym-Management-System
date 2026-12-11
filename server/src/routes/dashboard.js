import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { getDashboardData } from '../services/dashboardService.js';

const router = Router();
router.use(authenticate);

router.get('/', (_req, res, next) => {
  try {
    const data = getDashboardData();
    res.json(data);
  } catch (err) {
    next(err);
  }
});

export default router;
