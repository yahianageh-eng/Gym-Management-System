import express from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import { initDatabase, getDb } from './db/connection.js';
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

  app.use(cors({ origin: env.clientOrigin, credentials: true }));
  app.use(express.json({ limit: '1mb' }));

  initDatabase();

  app.get('/api/health', (_req, res) => {
    const db = getDb();
    const fk = db.prepare('PRAGMA foreign_keys;').get();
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
      tables[name] = db.prepare(`SELECT COUNT(*) AS cnt FROM ${name}`).get().cnt;
    }

    res.json({
      status: 'ok',
      database: 'sqlite3',
      foreignKeys: fk?.foreign_keys === 1,
      tables,
      timestamp: new Date().toISOString(),
    });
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
