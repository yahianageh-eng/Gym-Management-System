import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { getDashboardData } from '../services/dashboardService.js';

const router = Router();
router.use(authenticate);

router.get('/', async (_req, res, next) => {
  try {
    const data = await getDashboardData();
    res.json(data);
  } catch (err) {
    next(err);
  }
});

export default router;
