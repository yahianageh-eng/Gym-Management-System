import { getDb } from '../db/connection.js';
import { syncExpiredSubscriptions } from '../db/expirySync.js';
import { AppError } from '../middleware/errorHandler.js';
import { roundMoney, todayISO } from '../utils/helpers.js';

export function listMembers({ search, status } = {}) {
  syncExpiredSubscriptions();
  const db = getDb();
  const conditions = [];
  const params = [];

  if (search && search.trim()) {
    conditions.push('(m.full_name LIKE ? OR m.phone LIKE ? OR m.email LIKE ?)');
    const pattern = `%${search.trim()}%`;
    params.push(pattern, pattern, pattern);
  }
  if (status && ['Active', 'Inactive'].includes(status)) {
    conditions.push('m.status = ?');
    params.push(status);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  return db
    .prepare(
      `SELECT
         m.member_id,
         m.full_name,
         m.gender,
         m.date_of_birth,
         m.phone,
         m.email,
         m.address,
         m.emergency_contact,
         m.join_date,
         m.status,
         m.created_at,
         m.updated_at,
         s.subscription_id AS active_subscription_id,
         s.end_date AS active_subscription_end_date,
         s.status AS active_subscription_status,
         p.plan_name AS active_plan_name,
         t.trainer_id AS active_trainer_id,
         t.full_name AS active_trainer_name
       FROM members m
       LEFT JOIN subscriptions s
         ON s.member_id = m.member_id AND s.status = 'Active'
       LEFT JOIN membership_plans p
         ON p.plan_id = s.plan_id
       LEFT JOIN trainer_assignments ta
         ON ta.member_id = m.member_id AND ta.status = 'Active'
       LEFT JOIN trainers t
         ON t.trainer_id = ta.trainer_id
       ${whereClause}
       ORDER BY m.member_id DESC`
    )
    .all(...params);
}

export function getMemberDetail(memberId) {
  syncExpiredSubscriptions();
  const db = getDb();

  const member = db
    .prepare(
      `SELECT member_id, full_name, gender, date_of_birth, phone, email, address,
              emergency_contact, join_date, status, created_at, updated_at
       FROM members
       WHERE member_id = ?`
    )
    .get(memberId);

  if (!member) {
    throw new AppError(404, 'Member not found.');
  }

  const subscriptions = db
    .prepare(
      `SELECT
         s.subscription_id,
         s.plan_id,
         p.plan_name,
         p.duration_days,
         s.start_date,
         s.end_date,
         s.price_snapshot,
         s.status,
         s.created_at,
         u.full_name AS created_by_name,
         COALESCE((
           SELECT SUM(pay.amount)
           FROM payments pay
           WHERE pay.subscription_id = s.subscription_id AND pay.payment_status = 'Completed'
         ), 0) AS paid_amount
       FROM subscriptions s
       JOIN membership_plans p ON p.plan_id = s.plan_id
       JOIN users u ON u.user_id = s.created_by
       WHERE s.member_id = ?
       ORDER BY s.start_date DESC, s.subscription_id DESC`
    )
    .all(memberId)
    .map((sub) => {
      const paid = roundMoney(sub.paid_amount);
      const balance = roundMoney(Math.max(0, sub.price_snapshot - paid));
      return {
        ...sub,
        paid_amount: paid,
        outstanding_balance: balance,
        payment_state:
          balance <= 0 ? 'Paid' : paid > 0 ? 'Partially Paid' : 'Unpaid',
      };
    });

  const payments = db
    .prepare(
      `SELECT
         pay.payment_id,
         pay.subscription_id,
         p.plan_name,
         pay.amount,
         pay.payment_date,
         pay.payment_method,
         pay.payment_status,
         pay.reference_number,
         pay.notes,
         u.full_name AS recorded_by_name
       FROM payments pay
       JOIN subscriptions s ON s.subscription_id = pay.subscription_id
       JOIN membership_plans p ON p.plan_id = s.plan_id
       JOIN users u ON u.user_id = pay.recorded_by
       WHERE s.member_id = ?
       ORDER BY pay.payment_date DESC, pay.payment_id DESC`
    )
    .all(memberId);

  const trainer_assignments = db
    .prepare(
      `SELECT
         ta.assignment_id,
         ta.trainer_id,
         t.full_name AS trainer_name,
         t.specialization,
         ta.start_date,
         ta.end_date,
         ta.status,
         ta.notes
       FROM trainer_assignments ta
       JOIN trainers t ON t.trainer_id = ta.trainer_id
       WHERE ta.member_id = ?
       ORDER BY CASE WHEN ta.status = 'Active' THEN 0 ELSE 1 END, ta.start_date DESC`
    )
    .all(memberId);

  return {
    member,
    subscriptions,
    payments,
    trainer_assignments,
  };
}

export function createMember(data) {
  const db = getDb();
  const phone = data.phone.trim();
  const email = data.email ? data.email.trim().toLowerCase() : null;

  if (data.date_of_birth && data.date_of_birth >= todayISO()) {
    throw new AppError(400, 'Date of birth must be in the past.');
  }

  const dupPhone = db
    .prepare('SELECT member_id FROM members WHERE phone = ?')
    .get(phone);
  if (dupPhone) {
    throw new AppError(409, 'A member with this phone number already exists.');
  }

  if (email) {
    const dupEmail = db
      .prepare('SELECT member_id FROM members WHERE lower(email) = ?')
      .get(email);
    if (dupEmail) {
      throw new AppError(409, 'A member with this email address already exists.');
    }
  }

  const result = db
    .prepare(
      `INSERT INTO members (
         full_name, gender, date_of_birth, phone, email, address, emergency_contact, join_date, status
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Active')`
    )
    .run(
      data.full_name.trim(),
      data.gender || null,
      data.date_of_birth || null,
      phone,
      email,
      data.address ? data.address.trim() : null,
      data.emergency_contact.trim(),
      data.join_date || todayISO()
    );

  return getMemberDetail(Number(result.lastInsertRowid)).member;
}

export function updateMember(memberId, data) {
  const db = getDb();
  const existing = db
    .prepare('SELECT * FROM members WHERE member_id = ?')
    .get(memberId);

  if (!existing) {
    throw new AppError(404, 'Member not found.');
  }

  const nextDob =
    data.date_of_birth !== undefined ? data.date_of_birth : existing.date_of_birth;
  if (nextDob && nextDob >= todayISO()) {
    throw new AppError(400, 'Date of birth must be in the past.');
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
      .prepare('SELECT member_id FROM members WHERE phone = ? AND member_id != ?')
      .get(nextPhone, memberId);
    if (dupPhone) {
      throw new AppError(409, 'A member with this phone number already exists.');
    }
  }

  if (nextEmail && nextEmail !== (existing.email || '').toLowerCase()) {
    const dupEmail = db
      .prepare('SELECT member_id FROM members WHERE lower(email) = ? AND member_id != ?')
      .get(nextEmail, memberId);
    if (dupEmail) {
      throw new AppError(409, 'A member with this email address already exists.');
    }
  }

  db.prepare(
    `UPDATE members
     SET full_name = ?,
         gender = ?,
         date_of_birth = ?,
         phone = ?,
         email = ?,
         address = ?,
         emergency_contact = ?,
         status = ?,
         updated_at = CURRENT_TIMESTAMP
     WHERE member_id = ?`
  ).run(
    data.full_name !== undefined ? data.full_name.trim() : existing.full_name,
    data.gender !== undefined ? data.gender : existing.gender,
    nextDob,
    nextPhone,
    nextEmail,
    data.address !== undefined
      ? data.address
        ? data.address.trim()
        : null
      : existing.address,
    data.emergency_contact !== undefined
      ? data.emergency_contact.trim()
      : existing.emergency_contact,
    data.status !== undefined ? data.status : existing.status,
    memberId
  );

  return getMemberDetail(memberId).member;
}

export function deactivateMember(memberId) {
  return updateMember(memberId, { status: 'Inactive' });
}
