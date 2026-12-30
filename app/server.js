const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const crypto = require('crypto');
const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise');
const { MongoClient } = require('mongodb');

const app = express();
const port = Number(process.env.PORT || 3000);
const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017';
const mongoDbName = process.env.MONGO_DB || 'smart_campus_nosql';

let mongoClient = null;
let maintenanceCollection = null;
const sessions = new Map();

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'smart_campus_db',
  ...(process.env.DB_SSL === 'true' ? { ssl: {} } : {}),
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 10000
});

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'dist')));

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  return `${salt}:${crypto.scryptSync(password, salt, 64).toString('hex')}`;
}

function verifyPassword(password, storedHash) {
  if (typeof storedHash !== 'string') return false;
  const [salt, hash, ...extra] = storedHash.split(':');
  if (salt && hash && !extra.length && /^[a-f0-9]{128}$/i.test(hash)) {
    const expected = Buffer.from(hash, 'hex');
    const actual = crypto.scryptSync(password, salt, expected.length);
    return crypto.timingSafeEqual(actual, expected);
  }
  // Seed rows contain non-verifiable placeholder bcrypt strings; "password" is the demo credential.
  return storedHash.startsWith('$2') && password === 'password';
}

function normalizeRole(roleName) {
  return String(roleName || '').trim().toLowerCase();
}

function isAdminRole(roleName) {
  return normalizeRole(roleName) === 'admin';
}

function isFacultyRole(roleName) {
  return normalizeRole(roleName) === 'faculty';
}

const ALLOWED_ROLES = new Set(['student', 'faculty', 'admin']);

async function handleRegister(req, res) {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({ error: 'A JSON object is required.' });
  }
  const firstName = typeof body.first_name === 'string' ? body.first_name.trim() : '';
  const lastName = typeof body.last_name === 'string' ? body.last_name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const role = typeof body.role === 'string' ? body.role.trim().toLowerCase() : '';
  const missingFields = [
    !firstName && 'first_name',
    !lastName && 'last_name',
    !email && 'email',
    !password && 'password'
  ].filter(Boolean);
  if (missingFields.length) {
    return res.status(400).json({
      error: `Required fields are missing: ${missingFields.join(', ')}.`,
      missing_fields: missingFields
    });
  }
  if (!ALLOWED_ROLES.has(role)) {
    return res.status(400).json({ error: 'Invalid role. Must be student, faculty, or admin.' });
  }
  if (firstName.length > 50 || lastName.length > 50) return res.status(400).json({ error: 'Names must be 50 characters or fewer.' });
  if (email.length > 150 || !/^[^\s@]+@university\.edu\.in$/i.test(email)) {
    return res.status(400).json({ error: 'Use a valid @university.edu.in email for the selected role.' });
  }
  if (password.length < 8 || password.length > 128) {
    return res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
  }
  try {
    const [[existing], [roles]] = await Promise.all([
      pool.execute('SELECT user_id FROM `USER` WHERE email = ? LIMIT 1', [email]),
      pool.execute('SELECT role_id, role_name FROM ROLE WHERE LOWER(role_name) = ? LIMIT 1', [role])
    ]);
    if (existing.length) return res.status(409).json({ error: 'An account with this email already exists.' });
    if (!roles.length) {
      console.error(`Unable to register user: ${role} role is missing from ROLE.`);
      return res.status(500).json({ error: 'Selected role is not configured. Please contact an administrator.' });
    }

    await pool.execute(
      'INSERT INTO `USER` (first_name, last_name, email, password_hash, role_id, department_id, is_active) VALUES (?, ?, ?, ?, ?, NULL, 1)',
      [firstName, lastName, email, hashPassword(password), roles[0].role_id]
    );
    return res.status(201).json({ message: 'User registered successfully', role });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'An account with this email already exists.' });
    console.error('Failed to register user:', {
      code: error.code,
      errno: error.errno,
      sqlMessage: error.sqlMessage,
      message: error.message
    });
    if (error.code === 'ECONNREFUSED' || error.code === 'PROTOCOL_CONNECTION_LOST') {
      return res.status(500).json({ error: 'Database is currently unavailable. Please try again shortly.' });
    }
    return res.status(500).json({ error: 'Unable to register account due to a server error.' });
  }
}

app.post('/api/auth/register', handleRegister);
app.post('/api/signup', handleRegister);

app.post('/api/login', async (req, res) => {
  const body = req.body;
  if (!body || typeof body.email !== 'string' || typeof body.password !== 'string' || !body.email.trim() || !body.password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }
  try {
    const email = body.email.trim().toLowerCase();
    const selectedRole = typeof body.role === 'string' ? body.role.trim().toLowerCase() : '';
    const loginSql = `
      SELECT u.user_id, u.first_name, u.last_name, CONCAT_WS(' ', u.first_name, u.last_name) AS full_name,
             u.email, u.password_hash, r.role_id, r.role_name, r.requires_approval, r.max_booking_hours
      FROM \`USER\` AS u JOIN ROLE AS r ON r.role_id = u.role_id
      WHERE u.is_active = TRUE AND u.email = ?
      LIMIT 1
    `;
    const [users] = await pool.execute(loginSql, [email]);

    if (!users.length) {
      return res.status(401).json({ error: 'User not registered. Please sign up first.' });
    }
    if (!verifyPassword(body.password, users[0].password_hash)) {
      return res.status(401).json({ error: 'Incorrect password.' });
    }
    const actualRole = normalizeRole(users[0].role_name);
    if (selectedRole && actualRole !== selectedRole) {
      return res.status(403).json({ error: `This account is registered as ${actualRole}, not ${selectedRole}.` });
    }
    const { password_hash, ...user } = users[0];
    user.role_name = actualRole;
    user.requires_approval = Boolean(users[0].requires_approval);
    user.max_booking_hours = Number(users[0].max_booking_hours);
    const token = crypto.randomUUID();
    sessions.set(token, user);
    return res.status(200).json({ token, user });
  } catch (error) {
    console.error('Failed to sign in:', { code: error.code, sqlMessage: error.sqlMessage });
    if (error.code === 'ECONNREFUSED' || error.code === 'PROTOCOL_CONNECTION_LOST' || error.code === 'ECONNRESET') {
      return res.status(503).json({ error: 'Database is currently unavailable. Please try again shortly.' });
    }
    return res.status(500).json({ error: 'Unable to sign in.' });
  }
});

function authenticate(req, res, next) {
  const match = /^Bearer\s+(.+)$/i.exec(req.get('Authorization') || '');
  const user = match && sessions.get(match[1]);
  if (!user) return res.status(401).json({ error: 'Authentication required.' });
  req.user = user;
  return next();
}

app.post('/api/logout', authenticate, (req, res) => {
  const token = /^Bearer\s+(.+)$/i.exec(req.get('Authorization'))[1];
  sessions.delete(token);
  return res.json({ success: true });
});

app.get('/api/resources', async (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const filters = [];
  const values = [];

  if (search) {
    const term = `%${search}%`;
    filters.push(`(
      r.resource_name LIKE ?
      OR r.resource_code LIKE ?
      OR r.description LIKE ?
      OR rt.type_name LIKE ?
      OR l.building_name LIKE ?
      OR l.room_number LIKE ?
    )`);
    values.push(term, term, term, term, term, term);
  }

  const whereClause = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
  const sql = `
    SELECT
      r.resource_id,
      r.resource_code,
      r.resource_name,
      r.resource_type_id,
      rt.type_name AS resource_type,
      r.location_id,
      l.building_name,
      l.floor_number,
      l.room_number,
      l.campus,
      r.capacity,
      r.status,
      r.description
    FROM RESOURCE AS r
    JOIN RESOURCE_TYPE AS rt ON rt.resource_type_id = r.resource_type_id
    LEFT JOIN LOCATION AS l ON l.location_id = r.location_id
    ${whereClause}
    ORDER BY r.resource_name, r.resource_id
  `;

  const activeSql = `
    SELECT
      bi.resource_id,
      DATE_FORMAT(bi.start_time, '%Y-%m-%d %H:%i:%s') AS start_time,
      DATE_FORMAT(bi.end_time, '%Y-%m-%d %H:%i:%s') AS end_time,
      DATE_FORMAT(bi.start_time, '%H:%i') AS start_hhmm,
      DATE_FORMAT(bi.end_time, '%H:%i') AS end_hhmm,
      (bi.start_time <= NOW() AND bi.end_time > NOW()) AS is_active_now,
      (bi.start_time < DATE_ADD(CURDATE(), INTERVAL 1 DAY) AND bi.end_time > CURDATE()) AS is_today
    FROM BOOKING_ITEM AS bi
    JOIN BOOKING AS b ON b.booking_id = bi.booking_id
    WHERE LOWER(b.status) IN ('confirmed', 'approved')
      AND (
        (bi.start_time <= NOW() AND bi.end_time > NOW())
        OR (bi.start_time < DATE_ADD(CURDATE(), INTERVAL 1 DAY) AND bi.end_time > CURDATE())
      )
    ORDER BY bi.start_time ASC, bi.booking_item_id ASC
  `;

  try {
    const [[resources], [activeItems]] = await Promise.all([
      pool.execute(sql, values),
      pool.query(activeSql)
    ]);

    const bookingMap = new Map();
    for (const item of activeItems) {
      let entry = bookingMap.get(item.resource_id);
      if (!entry) {
        entry = { active: null, today: [] };
        bookingMap.set(item.resource_id, entry);
      }
      if (item.is_active_now && !entry.active) {
        entry.active = item;
      }
      if (item.is_today) {
        entry.today.push({
          start_time: item.start_time,
          end_time: item.end_time,
          start_hhmm: item.start_hhmm,
          end_hhmm: item.end_hhmm
        });
      }
    }

    const enriched = resources.map((resource) => {
      const info = bookingMap.get(resource.resource_id) || { active: null, today: [] };
      const baseStatus = String(resource.status || 'available').trim().toLowerCase();
      const isCurrentlyBooked = Boolean(info.active);
      const effectiveStatus = (isCurrentlyBooked && ['available', 'active'].includes(baseStatus))
        ? 'in_use'
        : baseStatus;

      return {
        ...resource,
        is_currently_booked: isCurrentlyBooked,
        effective_status: effectiveStatus,
        free_at: info.active ? info.active.end_time : null,
        free_at_time: info.active ? info.active.end_hhmm : null,
        today_bookings: info.today,
        today_booking_count: info.today.length
      };
    });

    res.json(enriched);
  } catch (error) {
    console.error('Failed to fetch resources:', {
      code: error.code,
      sqlMessage: error.sqlMessage
    });
    res.status(500).json({ success: false, error: 'Unable to fetch resources.' });
  }
});

// Read-only: approved booking windows for one resource on one date.
app.get('/api/resources/:id/bookings', async (req, res) => {
  const resourceId = Number(req.params.id);
  const date = req.query.date;
  if (!Number.isSafeInteger(resourceId) || resourceId <= 0) {
    return res.status(400).json({ error: 'Resource ID must be a positive integer.' });
  }
  if (!isValidDate(date)) {
    return res.status(400).json({ error: 'date must be a valid YYYY-MM-DD value.' });
  }
  try {
    const [rows] = await pool.execute(
      `SELECT
         DATE_FORMAT(bi.start_time, '%Y-%m-%d %H:%i:%s') AS start_time,
         DATE_FORMAT(bi.end_time, '%Y-%m-%d %H:%i:%s') AS end_time
       FROM BOOKING_ITEM AS bi
       JOIN BOOKING AS b ON b.booking_id = bi.booking_id
       WHERE bi.resource_id = ?
         AND LOWER(b.status) IN ('confirmed', 'approved')
         AND bi.start_time < DATE_ADD(?, INTERVAL 1 DAY)
         AND bi.end_time > ?
       ORDER BY bi.start_time ASC, bi.booking_item_id ASC`,
      [resourceId, date, date]
    );
    return res.json(rows);
  } catch (error) {
    console.error('Failed to fetch resource bookings:', { code: error.code, sqlMessage: error.sqlMessage });
    return res.status(500).json({ error: 'Unable to fetch booked slots.' });
  }
});

// Admin-only: set a resource to available / under_maintenance / retired.
app.patch('/api/resources/:id/status', authenticate, async (req, res) => {
  if (!isAdminRole(req.user.role_name)) {
    return res.status(403).json({ error: 'Only Admin can change resource status.' });
  }
  const resourceId = Number(req.params.id);
  const rawStatus = typeof req.body?.status === 'string' ? req.body.status.trim().toLowerCase() : '';
  const status = rawStatus === 'maintenance' ? 'under_maintenance' : rawStatus;
  if (!Number.isSafeInteger(resourceId) || resourceId <= 0) {
    return res.status(400).json({ error: 'Resource ID must be a positive integer.' });
  }
  if (!['available', 'under_maintenance', 'retired'].includes(status)) {
    return res.status(400).json({ error: "status must be 'available', 'maintenance' ('under_maintenance'), or 'retired'." });
  }
  try {
    const [result] = await pool.execute('UPDATE RESOURCE SET status = ? WHERE resource_id = ?', [status, resourceId]);
    if (!result.affectedRows) return res.status(404).json({ error: 'Resource not found.' });
    return res.json({ message: 'Resource status updated.', resource_id: resourceId, status });
  } catch (error) {
    console.error('Failed to update resource status:', { code: error.code, sqlMessage: error.sqlMessage });
    return res.status(500).json({ error: 'Unable to update resource status.' });
  }
});

app.get('/api/bookings', authenticate, async (req, res) => {
  const isAdmin = isAdminRole(req.user.role_name);
  const isFaculty = isFacultyRole(req.user.role_name);
  const sql = `
    SELECT
      b.booking_id,
      b.user_id,
      CONCAT(u.first_name, ' ', u.last_name) AS booked_by,
      u.email AS user_email,
      LOWER(ur.role_name) AS requester_role,
      bi.booking_item_id,
      bi.resource_id,
      r.resource_name,
      r.resource_code,
      DATE_FORMAT(b.booking_date, '%Y-%m-%d') AS booking_date,
      DATE_FORMAT(b.start_time, '%Y-%m-%d %H:%i:%s') AS start_time,
      DATE_FORMAT(b.end_time, '%Y-%m-%d %H:%i:%s') AS end_time,
      b.purpose,
      b.status,
      COALESCE(b.rejection_reason, CASE WHEN ap.decision = 'rejected' THEN ap.remarks END) AS rejection_reason,
      CONCAT(u.first_name, ' ', u.last_name) AS full_name,
      ap.approver_id,
      CONCAT(du.first_name, ' ', du.last_name) AS decided_by_name,
      du.email AS decided_by_email,
      LOWER(dr.role_name) AS decided_by_role,
      cn.cancelled_by,
      LOWER(cr.role_name) AS cancelled_by_role
    FROM BOOKING AS b
    JOIN \`USER\` AS u ON u.user_id = b.user_id
    JOIN ROLE AS ur ON ur.role_id = u.role_id
    LEFT JOIN APPROVAL AS ap ON ap.booking_id = b.booking_id AND ap.decision IN ('approved', 'rejected')
    LEFT JOIN \`USER\` AS du ON du.user_id = ap.approver_id
    LEFT JOIN ROLE AS dr ON dr.role_id = du.role_id
    LEFT JOIN CANCELLATION AS cn ON cn.booking_id = b.booking_id
    LEFT JOIN \`USER\` AS cu ON cu.user_id = cn.cancelled_by
    LEFT JOIN ROLE AS cr ON cr.role_id = cu.role_id
    LEFT JOIN (
      SELECT booking_id, MAX(booking_item_id) AS booking_item_id
      FROM BOOKING_ITEM
      GROUP BY booking_id
    ) AS bi_latest ON bi_latest.booking_id = b.booking_id
    LEFT JOIN BOOKING_ITEM AS bi ON bi.booking_item_id = bi_latest.booking_item_id
    LEFT JOIN RESOURCE AS r ON r.resource_id = bi.resource_id
    ${isAdmin ? '' : isFaculty
      ? "WHERE b.user_id = ? OR (LOWER(b.status) = 'pending' AND LOWER(ur.role_name) = 'student')"
      : 'WHERE b.user_id = ?'}
    ORDER BY CASE WHEN LOWER(b.status) = 'pending' THEN 0 ELSE 1 END, b.booking_id DESC
  `;

  try {
    const [bookings] = await pool.query(sql, isAdmin ? [] : [req.user.user_id]);
    res.json(bookings);
  } catch (error) {
    console.error('Failed to fetch bookings:', {
      code: error.code,
      sqlMessage: error.sqlMessage
    });
    res.status(500).json({ error: 'Unable to fetch bookings.' });
  }
});

app.patch('/api/bookings/:id/decision', authenticate, async (req, res) => {
  const isAdmin = isAdminRole(req.user.role_name);
  const isFaculty = isFacultyRole(req.user.role_name);
  if (!isAdmin && !isFaculty) {
    return res.status(403).json({ error: 'Only Faculty or Admin can approve or reject bookings.' });
  }

  const bookingId = Number(req.params.id);
  if (!Number.isSafeInteger(bookingId) || bookingId <= 0) {
    return res.status(400).json({ error: 'Booking ID must be a positive integer.' });
  }
  const decision = typeof req.body?.decision === 'string' ? req.body.decision.trim().toLowerCase() : '';
  if (!['approved', 'rejected'].includes(decision)) {
    return res.status(400).json({ error: "decision must be 'approved' or 'rejected'." });
  }

  let rejectionReason = null;
  if (decision === 'rejected') {
    const rawReason = req.body?.reason ?? req.body?.remarks;
    if (typeof rawReason !== 'string' || !rawReason.trim()) {
      return res.status(400).json({ error: 'Please provide a reason for rejection.' });
    }
    rejectionReason = rawReason.trim();
    if (rejectionReason.length > 255) {
      return res.status(400).json({ error: 'Rejection reason must be 255 characters or fewer.' });
    }
  }

  const remarks = decision === 'rejected'
    ? rejectionReason
    : (req.body?.remarks == null ? null : req.body.remarks);
  if (remarks !== null && typeof remarks !== 'string') {
    return res.status(400).json({ error: 'remarks must be a string or null.' });
  }

  let connection;
  let transactionStarted = false;
  try {
    const [owners] = await pool.execute(
      `SELECT b.status, r.role_name
       FROM BOOKING AS b
       JOIN \`USER\` AS u ON u.user_id = b.user_id
       JOIN ROLE AS r ON r.role_id = u.role_id
       WHERE b.booking_id = ?
       LIMIT 1`,
      [bookingId]
    );
    if (!owners.length) {
      return res.status(404).json({ error: `Booking ID ${bookingId} does not exist.` });
    }
    if (isFaculty && normalizeRole(owners[0].role_name) !== 'student') {
      return res.status(403).json({ error: 'Faculty can only review student requests.' });
    }

    const currentStatus = String(owners[0].status || '').toLowerCase();
    if (['cancelled', 'completed'].includes(currentStatus)) {
      return res.status(409).json({ error: `Cannot modify a ${currentStatus} booking.` });
    }
    if (decision === 'approved' && currentStatus === 'rejected') {
      return res.status(400).json({ error: 'Cannot approve a cancelled or rejected booking.' });
    }
    if (decision === 'approved' && ['confirmed', 'approved'].includes(currentStatus)) {
      return res.status(409).json({ error: 'Booking is already approved.' });
    }
    if (decision === 'rejected' && currentStatus === 'rejected') {
      return res.status(409).json({ error: 'Booking is already rejected.' });
    }
    if (currentStatus === 'pending' || !isAdmin) {
      connection = await pool.getConnection();
      if (decision === 'approved') {
        const [itemResources] = await connection.execute(
          `SELECT bi.resource_id, r.status
           FROM BOOKING_ITEM AS bi
           LEFT JOIN RESOURCE AS r ON r.resource_id = bi.resource_id
           WHERE bi.booking_id = ?`,
          [bookingId]
        );
        if (!itemResources.length || itemResources.some((row) => !row.status)) {
          return res.status(409).json({ error: 'Booking references a resource that does not exist.' });
        }
        if (itemResources.some((row) => String(row.status).toLowerCase() !== 'available')) {
          return res.status(409).json({ error: 'Resource is not available for booking.' });
        }
      }
      await connection.query(
        'CALL sp_approve_booking(?, ?, ?, ?, @approval_status_code, @approval_message)',
        [bookingId, req.user.user_id, decision, remarks]
      );
      const [[result]] = await connection.query(
        'SELECT @approval_status_code AS status_code, @approval_message AS message'
      );
      if (Number(result.status_code) !== 1) {
        const message = result.message || 'Unable to process booking decision.';
        if (/does not exist/i.test(message)) return res.status(404).json({ error: message });
        return res.status(409).json({ error: message });
      }
      await connection.execute(
        'UPDATE BOOKING SET rejection_reason = ? WHERE booking_id = ?',
        [decision === 'rejected' ? rejectionReason : null, bookingId]
      );
      return res.status(200).json({
        message: decision === 'approved' ? 'Booking approved successfully' : 'Booking rejected',
        booking_id: bookingId,
        status: decision === 'approved' ? 'confirmed' : 'rejected',
        rejection_reason: decision === 'rejected' ? rejectionReason : null
      });
    }

    // Admin override for non-pending bookings (e.g. confirmed -> rejected, rejected/cancelled -> confirmed).
    connection = await pool.getConnection();
    await connection.query('START TRANSACTION');
    transactionStarted = true;

    const [lockedBookings] = await connection.execute(
      'SELECT status FROM BOOKING WHERE booking_id = ? FOR UPDATE',
      [bookingId]
    );
    if (!lockedBookings.length) {
      await connection.query('ROLLBACK');
      transactionStarted = false;
      return res.status(404).json({ error: `Booking ID ${bookingId} does not exist.` });
    }

    const oldStatus = String(lockedBookings[0].status || '').toLowerCase();
    const targetStatus = decision === 'approved' ? 'confirmed' : 'rejected';

    if (decision === 'approved') {
      const [items] = await connection.execute(
        'SELECT resource_id FROM BOOKING_ITEM WHERE booking_id = ? ORDER BY resource_id',
        [bookingId]
      );
      for (const item of items) {
        const [resources] = await connection.execute(
          'SELECT resource_id, status FROM RESOURCE WHERE resource_id = ? FOR UPDATE',
          [item.resource_id]
        );
        if (!resources.length) {
          await connection.query('ROLLBACK');
          transactionStarted = false;
          return res.status(409).json({ error: 'Booking references a resource that does not exist.' });
        }
        if (String(resources[0].status || '').toLowerCase() !== 'available') {
          await connection.query('ROLLBACK');
          transactionStarted = false;
          return res.status(409).json({ error: 'Resource is not available for booking.' });
        }
      }

      const [[overlapRow]] = await connection.execute(
        `SELECT COUNT(*) AS conflict_count
         FROM BOOKING_ITEM AS target_item
         JOIN BOOKING_ITEM AS existing_item
           ON target_item.resource_id = existing_item.resource_id
          AND target_item.booking_item_id <> existing_item.booking_item_id
         JOIN BOOKING AS existing_booking
           ON existing_item.booking_id = existing_booking.booking_id
         WHERE target_item.booking_id = ?
           AND LOWER(existing_booking.status) IN ('confirmed', 'approved', 'completed')
           AND target_item.start_time < existing_item.end_time
           AND target_item.end_time > existing_item.start_time`,
        [bookingId]
      );
      if (Number(overlapRow.conflict_count) > 0) {
        await connection.query('ROLLBACK');
        transactionStarted = false;
        return res.status(409).json({
          error: `Conflict Detected: ${overlapRow.conflict_count} overlapping confirmed reservation(s) exist for requested resource slots.`
        });
      }

      const [[maintRow]] = await connection.execute(
        `SELECT COUNT(*) AS conflict_count
         FROM BOOKING_ITEM AS target_item
         JOIN MAINTENANCE AS m ON target_item.resource_id = m.resource_id
         WHERE target_item.booking_id = ?
           AND m.status IN ('open', 'in_progress')
           AND target_item.start_time < COALESCE(m.resolved_at, '2099-12-31 23:59:59')
           AND target_item.end_time > m.reported_at`,
        [bookingId]
      );
      if (Number(maintRow.conflict_count) > 0) {
        await connection.query('ROLLBACK');
        transactionStarted = false;
        return res.status(409).json({
          error: 'Conflict Detected: One or more requested resources are scheduled or undergoing maintenance.'
        });
      }
    }

    await connection.execute(
      'UPDATE BOOKING SET status = ?, rejection_reason = ? WHERE booking_id = ?',
      [targetStatus, decision === 'rejected' ? rejectionReason : null, bookingId]
    );

    await connection.execute(
      `INSERT INTO APPROVAL (booking_id, approver_id, decision, remarks, decided_at)
       VALUES (?, ?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE
         approver_id = VALUES(approver_id),
         decision = VALUES(decision),
         remarks = VALUES(remarks),
         decided_at = NOW()`,
      [bookingId, req.user.user_id, decision, remarks]
    );

    await connection.execute(
      `INSERT INTO AUDIT_LOG
        (booking_id, changed_by, action, old_status, new_status, change_details, changed_at)
       VALUES (?, ?, ?, ?, ?, ?, NOW())`,
      [
        bookingId,
        req.user.user_id,
        decision === 'approved' ? 'approval_granted' : 'approval_denied',
        oldStatus,
        targetStatus,
        JSON.stringify({
          override: true,
          approver_id: req.user.user_id,
          decision,
          remarks: remarks ?? 'N/A'
        })
      ]
    );

    await connection.query('COMMIT');
    transactionStarted = false;

    return res.status(200).json({
      message: decision === 'approved' ? 'Booking overridden and approved successfully' : 'Booking overridden and rejected',
      booking_id: bookingId,
      status: targetStatus,
      overridden: true
    });
  } catch (error) {
    if (connection && transactionStarted) {
      try {
        await connection.query('ROLLBACK');
      } catch (rollbackError) {
        console.error('Failed to roll back booking override:', {
          code: rollbackError.code,
          sqlMessage: rollbackError.sqlMessage
        });
      }
    }
    console.error('Failed to process booking decision:', { code: error.code, sqlMessage: error.sqlMessage });
    return res.status(500).json({ error: 'Unable to process booking decision. Please try again.' });
  } finally {
    if (connection) connection.release();
  }
});

function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
}

function normalizeDateTime(value) {
  if (typeof value !== 'string') {
    return null;
  }

  const trimmed = value.trim();
  const match = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (!match || !isValidDate(match[1])) {
    return null;
  }

  const hour = Number(match[2]);
  const minute = Number(match[3]);
  const second = match[4] === undefined ? 0 : Number(match[4]);
  if (hour > 23 || minute > 59 || second > 59) {
    return null;
  }

  return {
    value: `${match[1]} ${match[2]}:${match[3]}:${String(second).padStart(2, '0')}`,
    date: match[1]
  };
}

function parseWallClockUtcMs(normalizedSqlDateTime) {
  const [datePart, timePart] = normalizedSqlDateTime.split(' ');
  const [year, month, day] = datePart.split('-').map(Number);
  const [hour, minute, second] = timePart.split(':').map(Number);
  return Date.UTC(year, month - 1, day, hour, minute, second);
}

function validateBooking(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'A JSON object is required.' };
  }

  if (!Number.isSafeInteger(body.user_id) || body.user_id <= 0) {
    return { error: 'user_id must be a positive integer.' };
  }
  if (!Number.isSafeInteger(body.resource_id) || body.resource_id <= 0) {
    return { error: 'resource_id must be a positive integer.' };
  }

  const start = normalizeDateTime(body.start_time);
  const end = normalizeDateTime(body.end_time);
  if (!start || !end) {
    return { error: 'start_time and end_time must be valid DATETIME values.' };
  }

  const bookingDate = body.booking_date === undefined ? start.date : body.booking_date;
  if (!isValidDate(bookingDate)) {
    return { error: 'booking_date must be a valid YYYY-MM-DD date.' };
  }
  if (end.value <= start.value) {
    return { error: 'end_time must be later than start_time.' };
  }

  if (body.purpose !== undefined && body.purpose !== null && typeof body.purpose !== 'string') {
    return { error: 'purpose must be a string or null.' };
  }
  if (typeof body.purpose === 'string' && body.purpose.length > 255) {
    return { error: 'purpose must be no longer than 255 characters.' };
  }

  return {
    values: [
      body.user_id,
      body.resource_id,
      bookingDate,
      start.value,
      end.value,
      body.purpose === undefined ? null : body.purpose
    ]
  };
}

function getProcedureResultSets(result) {
  return Array.isArray(result) ? result[0] : null;
}

app.post('/api/bookings', authenticate, async (req, res) => {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({ success: false, error: 'A JSON object is required.' });
  }

  const bookingBody = { ...req.body, user_id: req.user.user_id };
  const validation = validateBooking(bookingBody);
  if (validation.error) {
    return res.status(400).json({ success: false, error: validation.error });
  }

  const [, resourceId, , normalizedStart, normalizedEnd] = validation.values;
  const startDate = new Date(normalizedStart.replace(' ', 'T'));
  const endDate = new Date(normalizedEnd.replace(' ', 'T'));
  if (!Number.isFinite(startDate.getTime()) || !Number.isFinite(endDate.getTime()) || endDate <= startDate) {
    return res.status(400).json({ error: 'End time must be strictly after start time.' });
  }

  const now = new Date();
  const graceMs = 60 * 1000;
  if (startDate.getTime() < now.getTime() - graceMs) {
    return res.status(400).json({
      error: 'Cannot book a time slot in the past. Please choose a current or future start time.'
    });
  }
  if (endDate.getTime() <= now.getTime()) {
    return res.status(400).json({
      error: 'Cannot book a time slot in the past. Please choose a future end time.'
    });
  }

  try {
    const [[roleRows], [resourceRows]] = await Promise.all([
      pool.execute(
        `SELECT r.role_name, r.requires_approval, r.max_booking_hours, r.max_advance_days, r.concurrent_bookings
         FROM \`USER\` AS u
         JOIN ROLE AS r ON r.role_id = u.role_id
         WHERE u.user_id = ?
         LIMIT 1`,
        [req.user.user_id]
      ),
      pool.execute(
        'SELECT resource_id, status FROM RESOURCE WHERE resource_id = ? LIMIT 1',
        [resourceId]
      )
    ]);

    if (!resourceRows.length) {
      return res.status(404).json({ error: 'Selected resource does not exist.' });
    }
    if (String(resourceRows[0].status || '').toLowerCase() !== 'available') {
      return res.status(409).json({ error: 'This resource is currently unavailable for booking.' });
    }

    const maxBookingHours = roleRows.length ? Number(roleRows[0].max_booking_hours) : null;
    const durationMs = parseWallClockUtcMs(normalizedEnd) - parseWallClockUtcMs(normalizedStart);
    if (Number.isFinite(maxBookingHours) && maxBookingHours > 0 && durationMs > maxBookingHours * 60 * 60 * 1000) {
      return res.status(400).json({
        error: `Exceeds your role's maximum booking duration of ${maxBookingHours} hours.`
      });
    }

    const maxAdvanceDays = roleRows.length ? Number(roleRows[0].max_advance_days) : null;
    if (Number.isFinite(maxAdvanceDays) && maxAdvanceDays > 0) {
      const todayLocalUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
      const [reqYear, reqMonth, reqDay] = normalizedStart.slice(0, 10).split('-').map(Number);
      const requestedDateUtc = Date.UTC(reqYear, reqMonth - 1, reqDay);
      const daysAhead = Math.round((requestedDateUtc - todayLocalUtc) / (24 * 60 * 60 * 1000));
      if (daysAhead > maxAdvanceDays) {
        const latestDate = new Date(todayLocalUtc + maxAdvanceDays * 24 * 60 * 60 * 1000);
        const latestAllowed = [
          latestDate.getUTCFullYear(),
          String(latestDate.getUTCMonth() + 1).padStart(2, '0'),
          String(latestDate.getUTCDate()).padStart(2, '0')
        ].join('-');
        return res.status(400).json({
          error: `Advance booking limit exceeded. Your role can book up to ${maxAdvanceDays} days in advance (latest allowed: ${latestAllowed}).`
        });
      }
    }

    const [[maintRow]] = await pool.execute(
      `SELECT COUNT(*) AS conflict_count
       FROM MAINTENANCE
       WHERE resource_id = ?
         AND LOWER(status) IN ('open', 'in_progress')
         AND ? < COALESCE(resolved_at, '2099-12-31 23:59:59')
         AND ? > reported_at`,
      [resourceId, normalizedStart, normalizedEnd]
    );
    if (Number(maintRow?.conflict_count) > 0) {
      return res.status(409).json({
        error: 'This resource is scheduled for or undergoing maintenance during the selected time range.'
      });
    }
    const [overlapRows] = await pool.execute(
      `SELECT b.booking_id, LOWER(b.status) AS status
       FROM BOOKING_ITEM AS bi
       JOIN BOOKING AS b ON b.booking_id = bi.booking_id
       WHERE bi.resource_id = ?
         AND LOWER(b.status) IN ('confirmed', 'approved', 'pending')
         AND ? < bi.end_time
         AND ? > bi.start_time
       ORDER BY
         CASE WHEN LOWER(b.status) IN ('confirmed', 'approved') THEN 0 ELSE 1 END,
         b.booking_id ASC`,
      [resourceId, normalizedStart, normalizedEnd]
    );

    const approvedOverlap = overlapRows.find(
      (row) => row.status === 'confirmed' || row.status === 'approved'
    );
    if (approvedOverlap) {
      return res.status(409).json({
        error: 'This resource already has an approved booking for the selected time range.',
        conflictType: 'approved'
      });
    }

    if (overlapRows.length > 0) {
      const isReviewer = isAdminRole(req.user.role_name) || isFacultyRole(req.user.role_name);
      if (isReviewer) {
        return res.status(409).json({
          error: 'A student already has a pending request for this slot. Review it in Approvals first or pick another time.',
          conflictType: 'pending',
          conflictingBookingId: overlapRows[0].booking_id
        });
      }
      return res.status(409).json({
        error: 'Another pending request already exists for this time slot. Please choose a different time.',
        conflictType: 'pending'
      });
    }

    const concurrentLimit = roleRows.length ? Number(roleRows[0].concurrent_bookings) : null;
    if (Number.isFinite(concurrentLimit) && concurrentLimit > 0) {
      const [[concurrentRow]] = await pool.execute(
        `SELECT COUNT(*) AS overlapping_count
         FROM BOOKING
         WHERE user_id = ?
           AND LOWER(status) IN ('pending', 'confirmed', 'approved')
           AND start_time < ?
           AND end_time > ?`,
        [req.user.user_id, normalizedEnd, normalizedStart]
      );
      if (Number(concurrentRow?.overlapping_count) >= concurrentLimit) {
        return res.status(409).json({
          error: `Concurrent booking limit reached. Your role allows up to ${concurrentLimit} overlapping active booking(s) at the same time.`,
          conflictType: 'concurrent_limit'
        });
      }
    }

    const [result] = await pool.query(
      'CALL sp_create_booking(?, ?, ?, ?, ?, ?)',
      validation.values
    );
    const resultSets = getProcedureResultSets(result);
    const bookingId = Array.isArray(resultSets) ? resultSets[0]?.booking_id : undefined;

    if (bookingId === undefined) {
      console.error('Booking procedure completed without returning a booking_id.');
      return res.status(500).json({ success: false, error: 'Unable to create booking.' });
    }

    const { user_id, resource_id, start_time, end_time } = bookingBody;
    const booking_id = bookingId;

    // Use requires_approval from the user's ROLE row to drive auto-approval.
    const requiresApproval = roleRows.length ? Boolean(roleRows[0].requires_approval) : true;
    let finalStatus = 'pending';
    let autoApproved = false;

    if (!requiresApproval) {
      let approvalConnection;
      try {
        approvalConnection = await pool.getConnection();
        await approvalConnection.query(
          "CALL sp_approve_booking(?, ?, 'approved', 'Auto-approved by role policy', @approval_status_code, @approval_message)",
          [bookingId, req.user.user_id]
        );
        const [[approvalResult]] = await approvalConnection.query(
          'SELECT @approval_status_code AS status_code, @approval_message AS message'
        );
        if (Number(approvalResult?.status_code) === 1) {
          finalStatus = 'confirmed';
          autoApproved = true;
        } else {
          console.warn('Auto-approval skipped for booking:', { booking_id, message: approvalResult?.message });
        }
      } finally {
        if (approvalConnection) approvalConnection.release();
      }
    }

    console.log('Booking request submitted successfully:', { booking_id, user_id, resource_id, start_time, end_time, status: finalStatus, auto_approved: autoApproved });

    return res.status(201).json({
      success: true,
      booking_id: bookingId,
      status: finalStatus,
      auto_approved: autoApproved,
      message: autoApproved
        ? 'Booking confirmed automatically.'
        : 'Booking request submitted and pending approval.'
    });

  } catch (error) {
    console.error('Failed to create booking:', {
      code: error.code,
      sqlMessage: error.sqlMessage
    });
    if (error.code === 'ER_SIGNAL_EXCEPTION') {
      const msg = String(error.sqlMessage || '');
      if (/does not exist/i.test(msg)) return res.status(404).json({ error: 'Selected resource does not exist.' });
      if (/end time must be later/i.test(msg)) return res.status(400).json({ error: 'End time must be strictly after start time.' });
      if (/not available/i.test(msg)) return res.status(409).json({ error: 'This resource is currently unavailable for booking.' });
      if (/already booked/i.test(msg)) return res.status(409).json({ error: 'This resource is already booked for the requested time range.' });
      return res.status(409).json({ error: 'This booking request conflicts with an existing reservation or policy.' });
    }
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        error: 'This booking conflicts with an existing reservation record. Please try again.'
      });
    }
    if (error.code === 'ER_LOCK_DEADLOCK' || error.code === 'ER_LOCK_WAIT_TIMEOUT') {
      return res.status(409).json({
        error: 'Another booking request is being processed for this resource. Please try again.'
      });
    }
    if (error.code === 'ER_CHECK_CONSTRAINT_VIOLATED') {
      return res.status(400).json({
        error: 'Invalid booking input: end time must be after start time and quantity must be at least 1.'
      });
    }
    if (error.code === 'ER_NO_REFERENCED_ROW_2') {
      return res.status(400).json({ error: 'Selected User ID or Resource ID does not exist.' });
    }
    if (error.code === 'ECONNREFUSED' || error.code === 'PROTOCOL_CONNECTION_LOST' || error.code === 'ECONNRESET') {
      return res.status(503).json({ error: 'Database connection was temporarily interrupted. Please try again.' });
    }
    return res.status(500).json({ error: 'Unable to create booking. Please try again.' });
  }
});

app.delete('/api/bookings/:id', authenticate, async (req, res) => {
  const bookingId = Number(req.params.id);
  if (!Number.isSafeInteger(bookingId) || bookingId <= 0) {
    return res.status(400).json({ error: 'Booking ID must be a positive integer.' });
  }

  let connection;
  let transactionStarted = false;
  try {
    connection = await pool.getConnection();
    await connection.query('START TRANSACTION');
    transactionStarted = true;

    const [bookings] = await connection.execute(
      'SELECT booking_id, user_id, status FROM BOOKING WHERE booking_id = ? FOR UPDATE',
      [bookingId]
    );
    if (!bookings.length) {
      await connection.query('ROLLBACK');
      transactionStarted = false;
      return res.status(404).json({ error: 'Booking not found.' });
    }

    const canCancelAny = isAdminRole(req.user.role_name);
    if (!canCancelAny && Number(bookings[0].user_id) !== Number(req.user.user_id)) {
      await connection.query('ROLLBACK');
      transactionStarted = false;
      return res.status(403).json({ error: 'Forbidden: you can only cancel your own bookings.' });
    }

    const currentStatus = String(bookings[0].status || '').toLowerCase();
    if (!['pending', 'confirmed', 'approved'].includes(currentStatus)) {
      await connection.query('ROLLBACK');
      transactionStarted = false;
      return res.status(409).json({ error: 'Only pending or approved bookings can be cancelled.' });
    }

    const [updateResult] = canCancelAny
      ? await connection.execute(
          "UPDATE BOOKING SET status = 'cancelled' WHERE booking_id = ? AND LOWER(status) IN ('pending', 'confirmed', 'approved')",
          [bookingId]
        )
      : await connection.execute(
          "UPDATE BOOKING SET status = 'cancelled' WHERE booking_id = ? AND user_id = ? AND LOWER(status) IN ('pending', 'confirmed', 'approved')",
          [bookingId, req.user.user_id]
        );

    if (updateResult.affectedRows !== 1) {
      await connection.query('ROLLBACK');
      transactionStarted = false;
      return res.status(409).json({ error: 'Booking could not be cancelled because its status changed.' });
    }

    // Full MySQL installs the cancellation trigger from 03_triggers_and_rbac.sql.
    // Some free managed MySQL tiers do not allow triggers, so write the same
    // records here when the trigger has not already created them. When an Admin
    // cancels another user's booking, ensure CANCELLATION records the actual actor.
    const [cancellations] = await connection.execute(
      'SELECT cancellation_id, cancelled_by FROM CANCELLATION WHERE booking_id = ? LIMIT 1',
      [bookingId]
    );
    if (!cancellations.length) {
      await connection.execute(
        'INSERT INTO CANCELLATION (booking_id, cancelled_by, reason) VALUES (?, ?, ?)',
        [bookingId, req.user.user_id, 'Cancelled through the booking dashboard']
      );
    } else if (Number(cancellations[0].cancelled_by) !== Number(req.user.user_id)) {
      await connection.execute(
        'UPDATE CANCELLATION SET cancelled_by = ?, reason = ? WHERE booking_id = ?',
        [req.user.user_id, 'Cancelled through the booking dashboard', bookingId]
      );
    }

    const [cancellationAudits] = await connection.execute(
      "SELECT audit_id FROM AUDIT_LOG WHERE booking_id = ? AND action = 'cancelled' AND new_status = 'cancelled' LIMIT 1",
      [bookingId]
    );
    if (!cancellationAudits.length) {
      await connection.execute(
        `INSERT INTO AUDIT_LOG
          (booking_id, changed_by, action, old_status, new_status, change_details, ip_address, user_agent)
         VALUES (?, ?, 'cancelled', ?, 'cancelled', ?, ?, ?)`,
        [
          bookingId,
          req.user.user_id,
          bookings[0].status,
          JSON.stringify({ source: 'booking_dashboard' }),
          req.ip || null,
          String(req.get('user-agent') || '').slice(0, 255) || null
        ]
      );
    }

    await connection.query('COMMIT');
    transactionStarted = false;

    console.log('Booking cancelled successfully:', { booking_id: bookingId });
    return res.status(200).json({
      success: true,
      booking_id: bookingId,
      message: 'Booking cancelled and slot released.'
    });
  } catch (error) {
    if (connection && transactionStarted) {
      try {
        await connection.query('ROLLBACK');
      } catch (rollbackError) {
        console.error('Failed to roll back booking cancellation:', {
          code: rollbackError.code,
          sqlMessage: rollbackError.sqlMessage
        });
      }
    }
    console.error('Failed to cancel booking:', {
      code: error.code,
      sqlMessage: error.sqlMessage
    });
    return res.status(500).json({ error: 'Unable to cancel booking. Please try again.' });
  } finally {
    if (connection) connection.release();
  }
});

const FALLBACK_MAINTENANCE_SEED = [
  {
    report_id: 'MR-2026-001',
    resource_id: 1,
    resource_code: 'LAB-CMP-01',
    resource_name: 'Computer Lab 1',
    category: 'Labs',
    issue_summary: 'Lab PC SSD upgrade and OS image check',
    severity: 'Low',
    status: 'Completed',
    inspection_date: new Date('2026-11-15T13:00:00Z'),
    technician: { name: 'Ramesh Yadav', staff_id: 'TECH-09' },
    telemetry: { workstations_checked: 60, avg_boot_time_sec: 14.2, avg_temp_celsius: 46.5 },
    checklist: [
      { check_item: 'SSD health and boot speed check', passed: true, notes: 'Upgraded failing drives and verified OS image.' },
      { check_item: 'Ethernet port and UPS backup check', passed: true, notes: 'All lab benches online.' }
    ],
    total_cost_usd: 120.0,
    downtime_hours: 4.0
  }
];

async function resetMongoConnection() {
  maintenanceCollection = null;
  if (mongoClient) {
    try {
      await mongoClient.close();
    } catch (_) {}
    mongoClient = null;
  }
}

function isMongoConnectionError(error) {
  const name = String(error?.name || '');
  const message = String(error?.message || '');
  return /ServerSelection|Network|Topology|Pool|Timeout|Connection/i.test(name)
    || /ECONNREFUSED|ECONNRESET|ETIMEDOUT|topology was destroyed|client must be connected/i.test(message);
}

async function getMaintenanceCollection() {
  if (maintenanceCollection) {
    return maintenanceCollection;
  }

  try {
    if (!mongoClient) {
      mongoClient = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 2500 });
    }
    await mongoClient.connect();
    const db = mongoClient.db(mongoDbName);
    await db.command({ ping: 1 });
    const collection = db.collection('maintenance_reports');

    const existingCount = await collection.countDocuments();
    if (existingCount === 0) {
      await collection.insertMany(FALLBACK_MAINTENANCE_SEED);
      console.log('Auto-seeded initial document(s) into MongoDB maintenance_reports.');
    }

    maintenanceCollection = collection;
    return maintenanceCollection;
  } catch (error) {
    console.warn('MongoDB unavailable (graceful fallback active):', error.message);
    await resetMongoConnection();
    return null;
  }
}

function normalizeSeverity(value) {
  if (typeof value !== 'string') return null;
  const map = { low: 'Low', medium: 'Medium', high: 'High', critical: 'Critical' };
  return map[value.trim().toLowerCase()] || null;
}

function normalizeMaintenanceStatus(value) {
  if (typeof value !== 'string') return null;
  const map = { open: 'Open', in_progress: 'In_Progress', 'in progress': 'In_Progress', completed: 'Completed' };
  return map[value.trim().toLowerCase()] || null;
}

app.get('/api/maintenance-reports', async (req, res) => {
  const col = await getMaintenanceCollection();
  if (!col) {
    return res.status(503).json({
      success: false,
      mongo_connected: false,
      error: 'MongoDB service is currently unavailable.',
      reports: [],
      breakdown: { by_severity: [], by_status: [], by_severity_and_status: [] }
    });
  }

  try {
    const [reports, facetResult] = await Promise.all([
      col.find({}).sort({ inspection_date: -1, _id: -1 }).toArray(),
      col.aggregate([
        {
          $facet: {
            by_severity: [
              {
                $group: {
                  _id: { $ifNull: ['$severity', 'Unspecified'] },
                  count: { $sum: 1 },
                  total_cost_usd: { $sum: { $ifNull: ['$total_cost_usd', 0] } }
                }
              },
              {
                $project: {
                  _id: 0,
                  severity: '$_id',
                  count: 1,
                  total_cost_usd: { $round: ['$total_cost_usd', 2] }
                }
              },
              { $sort: { count: -1, severity: 1 } }
            ],
            by_status: [
              {
                $group: {
                  _id: { $ifNull: ['$status', 'Unspecified'] },
                  count: { $sum: 1 },
                  total_cost_usd: { $sum: { $ifNull: ['$total_cost_usd', 0] } }
                }
              },
              {
                $project: {
                  _id: 0,
                  status: '$_id',
                  count: 1,
                  total_cost_usd: { $round: ['$total_cost_usd', 2] }
                }
              },
              { $sort: { count: -1, status: 1 } }
            ],
            by_severity_and_status: [
              {
                $group: {
                  _id: {
                    severity: { $ifNull: ['$severity', 'Unspecified'] },
                    status: { $ifNull: ['$status', 'Unspecified'] }
                  },
                  count: { $sum: 1 }
                }
              },
              {
                $project: {
                  _id: 0,
                  severity: '$_id.severity',
                  status: '$_id.status',
                  count: 1
                }
              },
              { $sort: { count: -1, severity: 1, status: 1 } }
            ]
          }
        }
      ]).toArray()
    ]);

    const breakdown = facetResult[0] || {
      by_severity: [],
      by_status: [],
      by_severity_and_status: []
    };

    return res.json({
      success: true,
      mongo_connected: true,
      total: reports.length,
      reports,
      breakdown
    });
  } catch (error) {
    console.error('Failed to fetch maintenance reports from MongoDB:', error.message);
    await resetMongoConnection();
    if (isMongoConnectionError(error)) {
      return res.status(503).json({
        success: false,
        mongo_connected: false,
        error: 'MongoDB service is currently unavailable.',
        reports: [],
        breakdown: { by_severity: [], by_status: [], by_severity_and_status: [] }
      });
    }
    return res.status(500).json({ success: false, error: 'Unable to fetch maintenance reports.' });
  }
});

app.post('/api/maintenance-reports', async (req, res) => {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({ success: false, error: 'A JSON object is required.' });
  }

  const resourceId = Number(body.resource_id);
  if (!Number.isSafeInteger(resourceId) || resourceId <= 0) {
    return res.status(400).json({ success: false, error: 'resource_id must be a positive integer.' });
  }

  const resourceName = typeof body.resource_name === 'string' ? body.resource_name.trim() : '';
  if (!resourceName) {
    return res.status(400).json({ success: false, error: 'resource_name is required.' });
  }

  const issueSummary = typeof body.issue_summary === 'string' ? body.issue_summary.trim() : '';
  if (!issueSummary) {
    return res.status(400).json({ success: false, error: 'issue_summary is required.' });
  }

  const severity = normalizeSeverity(body.severity);
  if (!severity) {
    return res.status(400).json({ success: false, error: 'severity must be one of Low, Medium, High, or Critical.' });
  }

  const status = body.status === undefined || body.status === null || (typeof body.status === 'string' && !body.status.trim())
    ? 'Open'
    : normalizeMaintenanceStatus(body.status);
  if (!status) {
    return res.status(400).json({ success: false, error: 'status must be one of Open, In_Progress, or Completed.' });
  }

  let technician;
  if (typeof body.technician === 'string' && body.technician.trim()) {
    technician = { name: body.technician.trim() };
  } else if (body.technician && typeof body.technician === 'object' && !Array.isArray(body.technician) && typeof body.technician.name === 'string' && body.technician.name.trim()) {
    technician = { ...body.technician, name: body.technician.name.trim() };
  } else {
    return res.status(400).json({ success: false, error: 'technician (name string or object with name) is required.' });
  }

  const telemetry = (body.telemetry && typeof body.telemetry === 'object' && !Array.isArray(body.telemetry))
    ? body.telemetry
    : {};

  const checklist = Array.isArray(body.checklist) ? body.checklist : [];
  if (body.checklist !== undefined && !Array.isArray(body.checklist)) {
    return res.status(400).json({ success: false, error: 'checklist must be an array.' });
  }

  const parsedCost = body.total_cost_usd === undefined || body.total_cost_usd === null || body.total_cost_usd === ''
    ? 0
    : (typeof body.total_cost_usd === 'boolean' ? NaN : Number(body.total_cost_usd));
  const parsedDowntime = body.downtime_hours === undefined || body.downtime_hours === null || body.downtime_hours === ''
    ? 0
    : (typeof body.downtime_hours === 'boolean' ? NaN : Number(body.downtime_hours));
  if (!Number.isFinite(parsedCost) || parsedCost < 0) {
    return res.status(400).json({ success: false, error: 'total_cost_usd must be a non-negative number.' });
  }
  if (!Number.isFinite(parsedDowntime) || parsedDowntime < 0) {
    return res.status(400).json({ success: false, error: 'downtime_hours must be a non-negative number.' });
  }

  const col = await getMaintenanceCollection();
  if (!col) {
    return res.status(503).json({
      success: false,
      mongo_connected: false,
      error: 'MongoDB service is currently unavailable.'
    });
  }

  const now = new Date();
  const doc = {
    report_id: typeof body.report_id === 'string' && body.report_id.trim()
      ? body.report_id.trim()
      : `MR-${now.getUTCFullYear()}-${Date.now()}`,
    resource_id: resourceId,
    ...(typeof body.resource_code === 'string' && body.resource_code.trim()
      ? { resource_code: body.resource_code.trim() }
      : {}),
    resource_name: resourceName,
    ...(typeof body.category === 'string' && body.category.trim()
      ? { category: body.category.trim() }
      : {}),
    issue_summary: issueSummary,
    severity,
    status,
    inspection_date: now,
    technician,
    telemetry,
    checklist,
    ...(Array.isArray(body.parts_replaced) ? { parts_replaced: body.parts_replaced } : {}),
    total_cost_usd: parsedCost,
    downtime_hours: parsedDowntime
  };

  try {
    const result = await col.insertOne(doc);
    console.log('Maintenance report logged in MongoDB:', { report_id: doc.report_id, resource_id: doc.resource_id, severity: doc.severity });
    return res.status(201).json({
      success: true,
      insertedId: result.insertedId,
      report_id: doc.report_id,
      report: doc
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ success: false, error: 'A maintenance report with this report_id already exists.' });
    }
    console.error('Failed to insert maintenance report into MongoDB:', error.message);
    await resetMongoConnection();
    if (isMongoConnectionError(error)) {
      return res.status(503).json({
        success: false,
        mongo_connected: false,
        error: 'MongoDB service is currently unavailable.'
      });
    }
    return res.status(500).json({ success: false, error: 'Unable to save maintenance report.' });
  }
});

app.use((error, req, res, next) => {
  if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
    return res.status(400).json({ success: false, error: 'Request body must contain valid JSON.' });
  }
  console.error('Unhandled server error:', error?.message || error);
  if (res.headersSent) return next(error);
  return res.status(500).json({ success: false, error: 'An unexpected server error occurred.' });
});

app.listen(port, async () => {
  console.log(`Smart Campus API listening on port ${port}`);
  console.log(`Open the app: http://localhost:${port}`);
  const col = await getMaintenanceCollection();
  if (col) {
    console.log(`Connected to MongoDB (${mongoDbName}.maintenance_reports)`);
  }
});
