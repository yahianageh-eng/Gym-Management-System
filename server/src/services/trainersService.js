import {
  dbAll,
  dbGet,
  dbInsert,
  dbRun,
  dialect,
  withTransactionAsync,
} from '../db/connection.js';
import { syncExpiredSubscriptions } from '../db/expirySync.js';
import { AppError } from '../middleware/errorHandler.js';
import { todayISO } from '../utils/helpers.js';

export async function listTrainers({ search, status } = {}) {
  const conditions = [];
  const params = [];
  const like = dialect.like();

  if (search && search.trim()) {
    conditions.push(
      `(t.full_name ${like} ? OR t.specialization ${like} ? OR t.phone ${like} ?)`
    );
    const pattern = `%${search.trim()}%`;
    params.push(pattern, pattern, pattern);
  }
  if (status && ['Active', 'Inactive'].includes(status)) {
    conditions.push('t.status = ?');
    params.push(status);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  return dbAll(
    `SELECT
       t.*,
       COUNT(CASE WHEN ta.status = 'Active' THEN 1 END) AS active_clients,
       COUNT(ta.assignment_id) AS total_assignments
     FROM trainers t
     LEFT JOIN trainer_assignments ta ON ta.trainer_id = t.trainer_id
     ${whereClause}
     GROUP BY t.trainer_id
     ORDER BY t.status ASC, t.full_name ASC`,
    params
  );
}

export async function getTrainerDetail(trainerId) {
  const trainer = await dbGet('SELECT * FROM trainers WHERE trainer_id = ?', [
    trainerId,
  ]);

  if (!trainer) {
    throw new AppError(404, 'Trainer not found.');
  }

  const assignments = await dbAll(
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
     ORDER BY CASE WHEN ta.status = 'Active' THEN 0 ELSE 1 END, ta.start_date DESC`,
    [trainerId]
  );

  return {
    trainer,
    active_assignments: assignments.filter((a) => a.status === 'Active'),
    past_assignments: assignments.filter((a) => a.status !== 'Active'),
  };
}

export async function createTrainer(data) {
  const phone = data.phone.trim();
  const email = data.email ? data.email.trim().toLowerCase() : null;

  const dupPhone = await dbGet('SELECT trainer_id FROM trainers WHERE phone = ?', [
    phone,
  ]);
  if (dupPhone) {
    throw new AppError(409, 'A trainer with this phone number already exists.');
  }

  if (email) {
    const dupEmail = await dbGet(
      'SELECT trainer_id FROM trainers WHERE lower(email) = ?',
      [email]
    );
    if (dupEmail) {
      throw new AppError(409, 'A trainer with this email address already exists.');
    }
  }

  const newId = await dbInsert(
    `INSERT INTO trainers (full_name, phone, email, specialization, hire_date, status)
     VALUES (?, ?, ?, ?, ?, 'Active')`,
    [
      data.full_name.trim(),
      phone,
      email,
      data.specialization.trim(),
      data.hire_date || todayISO(),
    ],
    'trainer_id'
  );

  return (await getTrainerDetail(newId)).trainer;
}

export async function updateTrainer(trainerId, data) {
  const existing = await dbGet('SELECT * FROM trainers WHERE trainer_id = ?', [
    trainerId,
  ]);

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
    const dupPhone = await dbGet(
      'SELECT trainer_id FROM trainers WHERE phone = ? AND trainer_id != ?',
      [nextPhone, trainerId]
    );
    if (dupPhone) {
      throw new AppError(409, 'A trainer with this phone number already exists.');
    }
  }

  if (nextEmail && nextEmail !== (existing.email || '').toLowerCase()) {
    const dupEmail = await dbGet(
      'SELECT trainer_id FROM trainers WHERE lower(email) = ? AND trainer_id != ?',
      [nextEmail, trainerId]
    );
    if (dupEmail) {
      throw new AppError(409, 'A trainer with this email address already exists.');
    }
  }

  const nextStatus = data.status !== undefined ? data.status : existing.status;
  if (nextStatus === 'Inactive' && existing.status === 'Active') {
    const row = await dbGet(
      `SELECT COUNT(*) AS cnt FROM trainer_assignments WHERE trainer_id = ? AND status = 'Active'`,
      [trainerId]
    );
    if (Number(row.cnt) > 0) {
      throw new AppError(
        400,
        'Cannot deactivate a trainer with active member assignments. End active assignments first.'
      );
    }
  }

  await dbRun(
    `UPDATE trainers
     SET full_name = ?,
         phone = ?,
         email = ?,
         specialization = ?,
         hire_date = ?,
         status = ?,
         updated_at = CURRENT_TIMESTAMP
     WHERE trainer_id = ?`,
    [
      data.full_name !== undefined ? data.full_name.trim() : existing.full_name,
      nextPhone,
      nextEmail,
      data.specialization !== undefined
        ? data.specialization.trim()
        : existing.specialization,
      data.hire_date !== undefined ? data.hire_date : existing.hire_date,
      nextStatus,
      trainerId,
    ]
  );

  return (await getTrainerDetail(trainerId)).trainer;
}

export async function deactivateTrainer(trainerId) {
  return updateTrainer(trainerId, { status: 'Inactive' });
}

export async function listAssignments({ status, trainer_id, member_id } = {}) {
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
  return dbAll(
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
     ORDER BY CASE WHEN ta.status = 'Active' THEN 0 ELSE 1 END, ta.start_date DESC`,
    params
  );
}

export async function assignTrainer({
  member_id,
  trainer_id,
  start_date,
  notes,
  replace_existing,
}) {
  await syncExpiredSubscriptions();
  const effectiveStart = start_date || todayISO();

  const assignmentId = await withTransactionAsync(async (tx) => {
    const member = await tx.get(
      'SELECT member_id, full_name, status FROM members WHERE member_id = ?',
      [member_id]
    );
    if (!member) {
      throw new AppError(404, 'Member not found.');
    }
    if (member.status !== 'Active') {
      throw new AppError(400, 'Cannot assign a trainer to an inactive member.');
    }

    const activeSub = await tx.get(
      `SELECT subscription_id FROM subscriptions WHERE member_id = ? AND status = 'Active'`,
      [member_id]
    );
    if (!activeSub) {
      throw new AppError(
        400,
        'Member must have an active subscription before being assigned a trainer.'
      );
    }

    const trainer = await tx.get(
      'SELECT trainer_id, full_name, status FROM trainers WHERE trainer_id = ?',
      [trainer_id]
    );
    if (!trainer) {
      throw new AppError(404, 'Trainer not found.');
    }
    if (trainer.status !== 'Active') {
      throw new AppError(400, 'Cannot assign an inactive trainer.');
    }

    const currentAssignment = await tx.get(
      `SELECT ta.assignment_id, ta.trainer_id, ta.start_date, t.full_name AS trainer_name
       FROM trainer_assignments ta
       JOIN trainers t ON t.trainer_id = ta.trainer_id
       WHERE ta.member_id = ? AND ta.status = 'Active'`,
      [member_id]
    );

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

      await tx.run(
        `UPDATE trainer_assignments
         SET status = 'Ended', end_date = ?, updated_at = CURRENT_TIMESTAMP
         WHERE assignment_id = ?`,
        [endDate, currentAssignment.assignment_id]
      );
    }

    return tx.insert(
      `INSERT INTO trainer_assignments (member_id, trainer_id, start_date, end_date, status, notes)
       VALUES (?, ?, ?, NULL, 'Active', ?)`,
      [member_id, trainer_id, effectiveStart, notes ? notes.trim() : null],
      'assignment_id'
    );
  });

  return dbGet(
    `SELECT
       ta.*,
       m.full_name AS member_name,
       t.full_name AS trainer_name,
       t.specialization
     FROM trainer_assignments ta
     JOIN members m ON m.member_id = ta.member_id
     JOIN trainers t ON t.trainer_id = ta.trainer_id
     WHERE ta.assignment_id = ?`,
    [assignmentId]
  );
}

export async function endTrainerAssignment(assignmentId, { end_date, notes } = {}) {
  const existing = await dbGet(
    'SELECT * FROM trainer_assignments WHERE assignment_id = ?',
    [assignmentId]
  );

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

  await dbRun(
    `UPDATE trainer_assignments
     SET status = 'Ended',
         end_date = ?,
         notes = COALESCE(?, notes),
         updated_at = CURRENT_TIMESTAMP
     WHERE assignment_id = ?`,
    [effectiveEnd, notes ? notes.trim() : null, assignmentId]
  );

  return dbGet('SELECT * FROM trainer_assignments WHERE assignment_id = ?', [
    assignmentId,
  ]);
}
