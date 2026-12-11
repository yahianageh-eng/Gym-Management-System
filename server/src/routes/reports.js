import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';
import {
  getRevenueReport,
  getSubscriptionsReport,
  getTrainerWorkloadReport,
} from '../services/reportsService.js';

const router = Router();

// Reports & Analytics are strictly Admin-only
router.use(authenticate, requireRole('Admin'));

router.get('/revenue', (req, res, next) => {
  try {
    const data = getRevenueReport({
      start_date: req.query.start_date,
      end_date: req.query.end_date,
    });
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get('/subscriptions', (req, res, next) => {
  try {
    const data = getSubscriptionsReport({
      start_date: req.query.start_date,
      end_date: req.query.end_date,
    });
    res.json(data);
  } catch (err) {
    next(err);
  }
});

router.get('/trainers', (_req, res, next) => {
  try {
    const data = getTrainerWorkloadReport();
    res.json(data);
  } catch (err) {
    next(err);
  }
});

export default router;
