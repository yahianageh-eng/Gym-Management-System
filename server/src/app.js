import express from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import { initDatabase, dbGet, isPostgres } from './db/connection.js';
import authRoutes from './routes/auth.js';
import settingsRoutes from './routes/settings.js';
import usersRoutes from './routes/users.js';
import membersRoutes from './routes/members.js';
import plansRoutes from './routes/plans.js';
import subscriptionsRoutes from './routes/subscriptions.js';
import paymentsRoutes from './routes/payments.js';
import trainersRoutes from './routes/trainers.js';
import dashboardRoutes from './routes/dashboard.js';
import reportsRoutes from './routes/reports.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin: env.clientOrigin === '*' ? true : env.clientOrigin,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  // Ensure DB schema is initialized before serving any API request (serverless-safe)
  app.use(async (_req, _res, next) => {
    try {
      await initDatabase();
      next();
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/health', async (_req, res, next) => {
    try {
      const pg = isPostgres();
      const tableNames = [
        'users',
        'members',
        'membership_plans',
        'subscriptions',
        'payments',
        'trainers',
        'trainer_assignments',
        'gym_settings',
      ];

      const tables = {};
      for (const name of tableNames) {
        const row = await dbGet(`SELECT COUNT(*) AS cnt FROM ${name}`);
        tables[name] = Number(row.cnt);
      }

      res.json({
        status: 'ok',
        database: pg ? 'postgresql' : 'sqlite3',
        foreignKeys: true,
        tables,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  });

  // Phase 2 routes
  app.use('/api/auth', authRoutes);
  app.use('/api/settings', settingsRoutes);
  app.use('/api/users', usersRoutes);

  // Phase 3 routes
  app.use('/api/members', membersRoutes);
  app.use('/api/plans', plansRoutes);
  app.use('/api/subscriptions', subscriptionsRoutes);
  app.use('/api/payments', paymentsRoutes);
  app.use('/api/trainers', trainersRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/reports', reportsRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
