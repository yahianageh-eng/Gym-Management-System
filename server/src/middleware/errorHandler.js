import { ZodError } from 'zod';

export class AppError extends Error {
  constructor(statusCode, message, details = undefined) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

export function notFoundHandler(_req, res) {
  res.status(404).json({ error: 'Endpoint not found.' });
}

export function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
  }

  if (err instanceof ZodError) {
    return res.status(400).json({
      error: 'Validation failed.',
      details: err.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      })),
    });
  }

  // Handle PostgreSQL & SQLite constraint errors safely without leaking raw SQL
  const pgCode = err?.code;
  const msg = typeof err?.message === 'string' ? err.message : '';

  if (pgCode === '23505' || msg.includes('UNIQUE constraint failed')) {
    return res.status(409).json({
      error: 'A record with this unique value already exists.',
    });
  }
  if (pgCode === '23503' || msg.includes('FOREIGN KEY constraint failed')) {
    return res.status(409).json({
      error: 'Operation violates a related record constraint.',
    });
  }
  if (pgCode === '23514' || msg.includes('CHECK constraint failed')) {
    return res.status(400).json({
      error: 'Provided data violates database validation rules.',
    });
  }

  console.error('[Server Error]', err);
  return res.status(500).json({
    error: 'An unexpected server error occurred.',
  });
}
