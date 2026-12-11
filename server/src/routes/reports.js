import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';
import {
  getRevenueReport,
  getSubscriptionsReport,
  getTrainerWorkloadReport,
} from '../services/reportsService.js';

const router = Router();
router.use(authenticate, requireRole('Admin'));

router.get('/revenue', async (req, res, next) => {
  try {
    const data = await getRevenueReport({
      start_date: req.query.start_date,
      end_date: req.query.end_date,
    });
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get('/subscriptions', async (req, res, next) => {
  try {
    const data = await getSubscriptionsReport({
      start_date: req.query.start_date,
      end_date: req.query.end_date,
    });
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get('/trainers', async (_req, res, next) => {
  try {
    const data = await getTrainerWorkloadReport();
    res.json(data);
  } catch (err) {
    next(err);
  }
});

export default router;
