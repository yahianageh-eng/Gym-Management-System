import { getDb, withTransaction } from '../db/connection.js';
import { syncExpiredSubscriptions } from '../db/expirySync.js';
import { AppError } from '../middleware/errorHandler.js';
import { todayISO } from '../utils/helpers.js';

export function listTrainers({ search, status } = {}) {
  const db = getDb();
  const conditions = [];
  const params = [];

  if (search && search.trim()) {
    conditions.push('(t.full_name LIKE ? OR t.specialization LIKE ? OR t.phone LIKE ?)');
    const pattern = `%${search.trim()}%`;
    params.push(pattern, pattern, pattern);
  }
  if (status && ['Active', 'Inactive'].includes(status)) {
    conditions.push('t.status = ?');
    params.push(status);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  return db
    .prepare(
      `SELECT
         t.*,
         COUNT(CASE WHEN ta.status = 'Active' THEN 1 END) AS active_clients,
         COUNT(ta.assignment_id) AS total_assignments
       FROM trainers t
       LEFT JOIN trainer_assignments ta ON ta.trainer_id = t.trainer_id
       ${whereClause}
       GROUP BY t.trainer_id
       ORDER BY t.status ASC, t.full_name ASC`
    )
    .all(...params);
}

export function getTrainerDetail(trainerId) {
  const db = getDb();
  const trainer = db
    .prepare('SELECT * FROM trainers WHERE trainer_id = ?')
    .get(trainerId);

  if (!trainer) {
    throw new AppError(404, 'Trainer not found.');
  }

  const assignments = db
    .prepare(
      `SELECT
         ta.assignment_id,
         ta.member_id,
         m.full_name AS member_name,
         m.phone AS member_phone,
         m.status AS member_status,
         ta.start_date,
         ta.end_date,
         ta.status,
         ta.notes
       FROM trainer_assignments ta
       JOIN members m ON m.member_id = ta.member_id
       WHERE ta.trainer_id = ?
       ORDER BY CASE WHEN ta.status = 'Active' THEN 0 ELSE 1 END, ta.start_date DESC`
    )
    .all(trainerId);

  return {
    trainer,
    active_assignments: assignments.filter((a) => a.status === 'Active'),
    past_assignments: assignments.filter((a) => a.status !== 'Active'),
  };
}

export function createTrainer(data) {
  const db = getDb();
  const phone = data.phone.trim();
  const email = data.email ? data.email.trim().toLowerCase() : null;

  const dupPhone = db
    .prepare('SELECT trainer_id FROM trainers WHERE phone = ?')
    .get(phone);
  if (dupPhone) {
    throw new AppError(409, 'A trainer with this phone number already exists.');
  }

  if (email) {
    const dupEmail = db
      .prepare('SELECT trainer_id FROM trainers WHERE lower(email) = ?')
      .get(email);
    if (dupEmail) {
      throw new AppError(409, 'A trainer with this email address already exists.');
    }
  }

  const result = db
    .prepare(
      `INSERT INTO trainers (full_name, phone, email, specialization, hire_date, status)
       VALUES (?, ?, ?, ?, ?, 'Active')`
    )
    .run(
      data.full_name.trim(),
      phone,
      email,
      data.specialization.trim(),
      data.hire_date || todayISO()
    );

  return getTrainerDetail(Number(result.lastInsertRowid)).trainer;
}

export function updateTrainer(trainerId, data) {
  const db = getDb();
  const existing = db
    .prepare('SELECT * FROM trainers WHERE trainer_id = ?')
    .get(trainerId);

  if (!existing) {
    throw new AppError(404, 'Trainer not found.');
  }

  const nextPhone = data.phone !== undefined ? data.phone.trim() : existing.phone;
  const nextEmail =
    data.email !== undefined
      ? data.email
        ? data.email.trim().toLowerCase()
        : null
      : existing.email;

  if (nextPhone !== existing.phone) {
    const dupPhone = db
      .prepare('SELECT trainer_id FROM trainers WHERE phone = ? AND trainer_id != ?')
      .get(nextPhone, trainerId);
    if (dupPhone) {
      throw new AppError(409, 'A trainer with this phone number already exists.');
    }
  }

  if (nextEmail && nextEmail !== (existing.email || '').toLowerCase()) {
    const dupEmail = db
      .prepare('SELECT trainer_id FROM trainers WHERE lower(email) = ? AND trainer_id != ?')
      .get(nextEmail, trainerId);
    if (dupEmail) {
      throw new AppError(409, 'A trainer with this email address already exists.');
    }
  }

  const nextStatus = data.status !== undefined ? data.status : existing.status;
  if (nextStatus === 'Inactive' && existing.status === 'Active') {
    const activeClients = db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM trainer_assignments WHERE trainer_id = ? AND status = 'Active'`
      )
      .get(trainerId).cnt;
    if (activeClients > 0) {
      throw new AppError(
        400,
        'Cannot deactivate a trainer with active member assignments. End active assignments first.'
      );
    }
  }

  db.prepare(
    `UPDATE trainers
     SET full_name = ?,
         phone = ?,
         email = ?,
         specialization = ?,
         hire_date = ?,
         status = ?,
         updated_at = CURRENT_TIMESTAMP
     WHERE trainer_id = ?`
  ).run(
    data.full_name !== undefined ? data.full_name.trim() : existing.full_name,
    nextPhone,
    nextEmail,
    data.specialization !== undefined
      ? data.specialization.trim()
      : existing.specialization,
    data.hire_date !== undefined ? data.hire_date : existing.hire_date,
    nextStatus,
    trainerId
  );

  return getTrainerDetail(trainerId).trainer;
}

export function deactivateTrainer(trainerId) {
  return updateTrainer(trainerId, { status: 'Inactive' });
}

export function listAssignments({ status, trainer_id, member_id } = {}) {
  const db = getDb();
  const conditions = [];
  const params = [];

  if (status && ['Active', 'Ended'].includes(status)) {
    conditions.push('ta.status = ?');
    params.push(status);
  }
  if (trainer_id) {
    conditions.push('ta.trainer_id = ?');
    params.push(Number(trainer_id));
  }
  if (member_id) {
    conditions.push('ta.member_id = ?');
    params.push(Number(member_id));
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  return db
    .prepare(
      `SELECT
         ta.*,
         m.full_name AS member_name,
         m.phone AS member_phone,
         t.full_name AS trainer_name,
         t.specialization
       FROM trainer_assignments ta
       JOIN members m ON m.member_id = ta.member_id
       JOIN trainers t ON t.trainer_id = ta.trainer_id
       ${whereClause}
       ORDER BY CASE WHEN ta.status = 'Active' THEN 0 ELSE 1 END, ta.start_date DESC`
    )
    .all(...params);
}

export function assignTrainer({ member_id, trainer_id, start_date, notes, replace_existing }) {
  syncExpiredSubscriptions();
  const effectiveStart = start_date || todayISO();

  const assignmentId = withTransaction((db) => {
    // BR-05: Active member with an Active subscription
    const member = db
      .prepare('SELECT member_id, full_name, status FROM members WHERE member_id = ?')
      .get(member_id);
    if (!member) {
      throw new AppError(404, 'Member not found.');
    }
    if (member.status !== 'Active') {
      throw new AppError(400, 'Cannot assign a trainer to an inactive member.');
    }

    const activeSub = db
      .prepare(
        `SELECT subscription_id FROM subscriptions WHERE member_id = ? AND status = 'Active'`
      )
      .get(member_id);
    if (!activeSub) {
      throw new AppError(
        400,
        'Member must have an active subscription before being assigned a trainer.'
      );
    }

    // BR-05: Active trainer
    const trainer = db
      .prepare('SELECT trainer_id, full_name, status FROM trainers WHERE trainer_id = ?')
      .get(trainer_id);
    if (!trainer) {
      throw new AppError(404, 'Trainer not found.');
    }
    if (trainer.status !== 'Active') {
      throw new AppError(400, 'Cannot assign an inactive trainer.');
    }

    // BR-06: Single active trainer per member
    const currentAssignment = db
      .prepare(
        `SELECT ta.assignment_id, ta.trainer_id, ta.start_date, t.full_name AS trainer_name
         FROM trainer_assignments ta
         JOIN trainers t ON t.trainer_id = ta.trainer_id
         WHERE ta.member_id = ? AND ta.status = 'Active'`
      )
      .get(member_id);

    if (currentAssignment) {
      if (currentAssignment.trainer_id === trainer_id) {
        throw new AppError(
          409,
          `${member.full_name} is already actively assigned to ${trainer.full_name}.`
        );
      }
      if (!replace_existing) {
        throw new AppError(
          409,
          `${member.full_name} already has an active trainer (${currentAssignment.trainer_name}). Confirm reassignment to replace.`,
          { current_assignment: currentAssignment }
        );
      }

      const endDate =
        effectiveStart >= currentAssignment.start_date
          ? effectiveStart
          : currentAssignment.start_date;

      db.prepare(
        `UPDATE trainer_assignments
         SET status = 'Ended', end_date = ?, updated_at = CURRENT_TIMESTAMP
         WHERE assignment_id = ?`
      ).run(endDate, currentAssignment.assignment_id);
    }

    const res = db
      .prepare(
        `INSERT INTO trainer_assignments (member_id, trainer_id, start_date, end_date, status, notes)
         VALUES (?, ?, ?, NULL, 'Active', ?)`
      )
      .run(
        member_id,
        trainer_id,
        effectiveStart,
        notes ? notes.trim() : null
      );

    return Number(res.lastInsertRowid);
  });

  const db = getDb();
  return db
    .prepare(
      `SELECT
         ta.*,
         m.full_name AS member_name,
         t.full_name AS trainer_name,
         t.specialization
       FROM trainer_assignments ta
       JOIN members m ON m.member_id = ta.member_id
       JOIN trainers t ON t.trainer_id = ta.trainer_id
       WHERE ta.assignment_id = ?`
    )
    .get(assignmentId);
}

export function endTrainerAssignment(assignmentId, { end_date, notes } = {}) {
  const db = getDb();
  const existing = db
    .prepare('SELECT * FROM trainer_assignments WHERE assignment_id = ?')
    .get(assignmentId);

  if (!existing) {
    throw new AppError(404, 'Trainer assignment not found.');
  }
  if (existing.status !== 'Active') {
    throw new AppError(400, 'This trainer assignment has already ended.');
  }

  const effectiveEnd = end_date || todayISO();
  if (effectiveEnd < existing.start_date) {
    throw new AppError(400, 'End date cannot be earlier than start date.');
  }

  db.prepare(
    `UPDATE trainer_assignments
     SET status = 'Ended',
         end_date = ?,
         notes = COALESCE(?, notes),
         updated_at = CURRENT_TIMESTAMP
     WHERE assignment_id = ?`
  ).run(effectiveEnd, notes ? notes.trim() : null, assignmentId);

  return db
    .prepare('SELECT * FROM trainer_assignments WHERE assignment_id = ?')
    .get(assignmentId);
}
