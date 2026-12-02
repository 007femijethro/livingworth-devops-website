// @ts-nocheck
import { registerProjectRoutes } from './projects.js';
import { startMissingWorkAlerts } from './missing-work.js';
import 'dotenv/config';
import {intakeQuote} from './intake-offer.js';
import {registerReviewerAccessRoutes} from './reviewer-access.js';
import {registerProbationRoutes,startProbationScheduler} from './probation.js';
import { registerBiometricLoginRoutes } from './biometric-login.js';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { createServer } from 'node:http';
import { Server as SocketServer } from 'socket.io';
import { pool } from './db.js';
import { registerCalendarRoutes } from './calendar.js';
import { registerPushRoutes,startPushWorker } from './push.js';
import { registerProfilePictureRoutes } from './profile-pictures.js';
import { getAcademySettings, loadAcademySettings, registerAcademySettingsRoutes } from './academy-settings.js';
import { createToken, requireAdmin, requireAuth, requireStaff, verifyToken } from './auth.js';
import { configureQuizSockets, registerQuizRoutes } from './quiz.js';
import { configureEmailControl, isEmailDeliveryEnabled, sendApplicationDecision, sendApplicationEmails, sendEmailChangeCode, sendPasswordReset, sendTestEmail, verifyEmailConnection } from './mailer.js';
import { registerLearningRoutes } from './learning.js';
import { registerMobileUpdateRoutes } from './mobile-updates.js';
import { registerClassActivityRoutes, regradeShortAnswers } from './class-activities.js';
import { registerMaterialExportRoutes } from './material-export.js';
import { registerAnnouncementRoutes } from './announcements.js';
import { registerAnalyticsRoutes } from './analytics.js';
import { registerStudentDirectoryRoutes } from './student-records.js';
import { registerLearnerProfileRoutes } from './learner-profile.js';
import { registerProfileChangeRoutes } from './profile-changes.js';
import { notifyUser, registerNotificationRoutes } from './notifications.js';
import { ensurePostgresSchema } from './schema.js';
import { startReminderScheduler } from './reminders.js';
import { registerStoryRoutes } from './stories.js';
import { registerCertificateRoutes } from './certificates.js';
import { registerLiveClassRoutes, startLiveClassAttendanceScheduler } from './live-classes.js';
import { identityHash, logger, requestLogger } from './logger.js';

const app = express();
const httpServer = createServer(app);
const io = new SocketServer(httpServer, { cors: { origin: true, credentials: true } });
const port = Number(process.env.PORT || 5000);
configureEmailControl(pool);

app.use(helmet());
app.use(['/api', '/uploads'], (_req, res, next) => { res.set('X-Robots-Tag', 'noindex, nofollow'); next(); });
app.use(cors());
app.use(requestLogger);
app.use('/api/admin/quizzes/import', express.text({ type: ['text/csv', 'text/plain'], limit: '2mb' }));
app.use(express.json());
registerAcademySettingsRoutes(app, pool, requireAuth, requireAdmin);
registerReviewerAccessRoutes(app,pool,requireAuth,requireAdmin);
registerProfilePictureRoutes(app, pool, requireAuth);
app.use('/uploads', express.static(process.env.UPLOAD_DIR || '/app/uploads'));

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'connected' });
  } catch (error) {
    res.status(503).json({ status: 'error', database: 'unavailable' });
  }
});

app.get('/api/staff/email-health', requireAuth, requireStaff, async (_req, res) => {
  const result = await verifyEmailConnection();
  res.status(result.connected ? 200 : 503).json(result);
});

app.post('/api/staff/email-test', requireAuth, requireStaff, async (req, res, next) => {
  try {
    if (!await isEmailDeliveryEnabled()) return res.status(200).json({ message: 'Email notifications are currently switched off. No test email was sent.' });
    const [users] = await pool.execute('SELECT full_name AS fullName, email FROM users WHERE id = ?', [req.user.id]);
    if (!users.length) return res.status(404).json({ message: 'Staff account not found.' });
    const sent = await sendTestEmail(users[0]);
    res.status(sent ? 200 : 503).json({ message: sent ? `Test email sent to ${users[0].email}.` : 'Email is not configured or the SMTP connection failed.' });
  } catch (error) { next(error); }
});

app.get('/api/staff/email-settings', requireAuth, requireStaff, async (_req, res, next) => {
  try {
    const [settings] = await pool.execute("SELECT enabled, updated_at AS updatedAt FROM system_settings WHERE setting_key = 'email_notifications'");
    res.json({ enabled: settings.length ? settings[0].enabled === true : true, updatedAt: settings[0]?.updatedAt || null });
  } catch (error) { next(error); }
});

app.patch('/api/staff/email-settings', requireAuth, requireStaff, async (req, res, next) => {
  try {
    if (typeof req.body.enabled !== 'boolean') return res.status(400).json({ message: 'Choose whether email notifications should be on or off.' });
    await pool.execute(`INSERT INTO system_settings (setting_key, enabled, updated_by, updated_at)
      VALUES ('email_notifications', ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT (setting_key) DO UPDATE SET enabled = EXCLUDED.enabled, updated_by = EXCLUDED.updated_by, updated_at = CURRENT_TIMESTAMP`,
    [req.body.enabled, req.user.id]);
    await loadAcademySettings(pool);
    res.json({ enabled: req.body.enabled, message: req.body.enabled
      ? 'Email notifications are ON. The system can send emails again.'
      : 'Email notifications are OFF. No system emails will be sent to anyone.' });
  } catch (error) { next(error); }
});

app.get('/api/admin/class-settings', requireAuth, requireAdmin, async (_req, res, next) => {
  try {
    const [rows] = await pool.execute("SELECT value_text AS value, updated_at AS updatedAt FROM system_settings WHERE setting_key='class_code_expiry_hours'");
    res.json({ expiryHours: Number.parseInt(rows[0]?.value, 10) || 72, updatedAt: rows[0]?.updatedAt || null });
  } catch (error) { next(error); }
});

app.patch('/api/admin/class-settings', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const expiryHours = Number.parseInt(req.body.expiryHours, 10);
    if (!Number.isInteger(expiryHours) || expiryHours < 1 || expiryHours > 720) return res.status(400).json({ message: 'Choose an expiry time between 1 and 720 hours.' });
    await pool.execute(`INSERT INTO system_settings (setting_key,enabled,value_text,updated_by,updated_at)
      VALUES ('class_code_expiry_hours',TRUE,?,?,CURRENT_TIMESTAMP)
      ON CONFLICT (setting_key) DO UPDATE SET value_text=EXCLUDED.value_text,updated_by=EXCLUDED.updated_by,updated_at=CURRENT_TIMESTAMP`,
    [String(expiryHours), req.user.id]);
    await pool.execute(`UPDATE live_classes SET attendance_expires_at=scheduled_at + (? * INTERVAL '1 hour')
      WHERE attendance_code IS NOT NULL AND attendance_finalized_at IS NULL`, [expiryHours]);
    await loadAcademySettings(pool);
    res.json({ expiryHours, message: `Class attendance codes now expire after ${expiryHours} hours.` });
  } catch (error) { next(error); }
});

app.get('/api/courses', async (_req, res, next) => {
  try {
    const [courses] = await pool.query(
      'SELECT id, title, description, duration, level FROM courses ORDER BY id'
    );
    res.json(courses);
  } catch (error) {
    next(error);
  }
});

app.post('/api/auth/register', async (req, res, next) => {
  try {
    const intake = getAcademySettings();
    if (!intake.registrationOpen) return res.status(403).json({ message: 'Applications are currently closed. Please contact the academy for the next intake.' });
    const { firstName, lastName, email, password, phone = '', gender, country, stateCity,
      employmentStatus, educationalLevel, courseChoice, learningMode, techExperience, termsAccepted } = req.body;
    const required = [firstName, lastName, email, phone, gender, country, stateCity, employmentStatus,
      educationalLevel, courseChoice, learningMode, techExperience];
    if (required.some(value => !String(value || '').trim()) || !password) {
      return res.status(400).json({ message: 'Please complete every required field.' });
    }
    if (termsAccepted !== 'on' && termsAccepted !== true) return res.status(400).json({ message: 'You must accept the Livingworth Academy Terms and Conditions.' });
    if (password.length < 8) return res.status(400).json({ message: 'Password must contain at least 8 characters.' });
    const normalEmail = email.trim().toLowerCase();
    const [existing] = await pool.execute('SELECT id FROM users WHERE email = ?', [normalEmail]);
    if (existing.length) return res.status(409).json({ message: 'An account already exists for this email.' });
    let quote;
    try { quote = intakeQuote(intake, learningMode); } catch (error) { return res.status(400).json({message:error.message}); }
    const passwordHash = await bcrypt.hash(password, 12);
    await pool.execute(
      `INSERT INTO users (full_name, first_name, last_name, email, password_hash, phone, gender, country,
        state_city, employment_status, educational_level, course_choice, learning_mode, tech_experience, terms_accepted, cohort, application_fee, offer_closes_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE, ?, ?, ?)`,
      [`${firstName.trim()} ${lastName.trim()}`, firstName.trim(), lastName.trim(), normalEmail, passwordHash,
        phone.trim(), gender, country, stateCity.trim(), employmentStatus, educationalLevel, courseChoice, learningMode, techExperience, intake.applicationCohort, quote.fee, quote.offerClosesAt]
    );
    const emailResults = await sendApplicationEmails({
      fullName: `${firstName.trim()} ${lastName.trim()}`,
      email: normalEmail,
      courseChoice, learningMode, cohort: intake.applicationCohort, ...quote
    });
    const emailSent = emailResults[0].status === 'fulfilled' && emailResults[0].value === true;
    res.status(201).json({
      message: `Application for Cohort ${intake.applicationCohort} received. You can log in after an administrator approves your account.`,
      cohort: intake.applicationCohort, learningMode, ...quote,
      emailSent
    });
  } catch (error) { next(error); }
});

registerBiometricLoginRoutes(app, pool, requireAuth, createToken);

app.post('/api/auth/login', async (req, res, next) => {
  try {
    const { email, password, portal = 'student' } = req.body;
    const [rows] = await pool.execute('SELECT *, locked_until > NOW() AS is_locked FROM users WHERE email = ?', [email?.trim().toLowerCase()]);
    const user = rows[0];
    if (user?.is_locked) {
      logger.warn('login_blocked', { requestId: req.requestId, userId: user.id, reason: 'locked' });
      return res.status(429).json({ message: 'Too many incorrect attempts. Try again in 15 minutes.' });
    }
    if (!user || !(await bcrypt.compare(password || '', user.password_hash))) {
      if (user) await pool.execute(`UPDATE users SET failed_login_attempts = failed_login_attempts + 1,
        locked_until = CASE WHEN failed_login_attempts + 1 >= 5 THEN DATE_ADD(NOW(), INTERVAL 15 MINUTE) ELSE locked_until END WHERE id = ?`, [user.id]);
      logger.warn('login_failed', { requestId: req.requestId, userId: user?.id || null, emailHash: identityHash(email), reason: 'invalid_credentials' });
      return res.status(401).json({ message: 'Incorrect email or password.' });
    }
    if (!['student', 'staff'].includes(portal)) return res.status(400).json({ message: 'Choose Student or Staff login.' });
    const correctPortal = portal === 'student' ? user.role === 'student' : ['mentor', 'admin'].includes(user.role);
    if (!correctPortal) return res.status(403).json({ message: `This account belongs in the ${user.role === 'student' ? 'Student' : 'Staff'} login.` });
    if (user.role === 'student' && user.status === 'expelled') {
      return res.status(403).json({ message: 'Your account has been expelled from Livingworth Academy. Please contact the Lead Mentor.' });
    }
    if (user.role === 'student' && user.status !== 'approved') {
      return res.status(403).json({ message: user.status === 'pending' ? 'Your registration is awaiting administrator approval.' : 'Your registration was not approved.' });
    }
    await pool.execute('UPDATE users SET failed_login_attempts = 0, locked_until = NULL WHERE id = ?', [user.id]);
    logger.info('login_succeeded', { requestId: req.requestId, userId: user.id, role: user.role, portal });
    res.json({ token: await createToken(user), user: { id: user.id, fullName: user.full_name, email: user.email, role: user.role, status: user.status, isClassRep: Boolean(user.is_class_rep), profilePicture: user.profile_picture || null, mustChangePassword: Boolean(user.must_change_password) } });
  } catch (error) { next(error); }
});

app.post('/api/auth/forgot-password', async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const [users] = await pool.execute("SELECT id, full_name AS fullName, email FROM users WHERE email = ? AND status = 'approved'", [email]);
    if (users.length) {
      const token = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
      await pool.execute('UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL', [users[0].id]);
      await pool.execute('INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 30 MINUTE))', [users[0].id, tokenHash]);
      const publicUrl = String(process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
      await sendPasswordReset(users[0], `${publicUrl}/?reset=${token}`);
    }
    res.json({ message: 'If an approved account exists for that email, a password-reset link has been sent.' });
  } catch (error) { next(error); }
});

app.post('/api/auth/reset-password', async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const tokenHash = crypto.createHash('sha256').update(String(req.body.token || '')).digest('hex');
    const password = String(req.body.password || '');
    if (password.length < 8) return res.status(400).json({ message: 'Password must contain at least 8 characters.' });
    await connection.beginTransaction();
    const [tokens] = await connection.execute(`SELECT prt.id, prt.user_id AS userId FROM password_reset_tokens prt
      JOIN users u ON u.id = prt.user_id
      WHERE prt.token_hash = ? AND prt.used_at IS NULL AND prt.expires_at > NOW()
        AND u.status = 'approved' FOR UPDATE`, [tokenHash]);
    if (!tokens.length) { await connection.rollback(); return res.status(400).json({ message: 'This reset link is invalid or has expired.' }); }
    const passwordHash = await bcrypt.hash(password, 12);
    await connection.execute('UPDATE users SET password_hash = ?, failed_login_attempts = 0, locked_until = NULL, must_change_password = FALSE WHERE id = ?', [passwordHash, tokens[0].userId]);
    await connection.execute('UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL', [tokens[0].userId]);
    await connection.commit();
    res.json({ message: 'Password changed successfully. You can now sign in.' });
  } catch (error) { await connection.rollback(); next(error); }
  finally { connection.release(); }
});

app.patch('/api/auth/change-password', requireAuth, async (req, res, next) => {
  try {
    const currentPassword = String(req.body.currentPassword || '');
    const newPassword = String(req.body.newPassword || '');
    if (newPassword.length < 8) return res.status(400).json({ message: 'New password must contain at least 8 characters.' });
    const [users] = await pool.execute('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
    if (!users.length || !(await bcrypt.compare(currentPassword, users[0].password_hash))) return res.status(400).json({ message: 'Your current password is incorrect.' });
    await pool.execute('UPDATE users SET password_hash = ?, must_change_password = FALSE WHERE id = ?', [await bcrypt.hash(newPassword, 12), req.user.id]);
    res.json({ message: 'Password changed successfully.', token: await createToken({ ...req.user, mustChangePassword: false }, req.user) });
  } catch (error) { next(error); }
});

app.post('/api/auth/change-email/request', requireAuth, async (req, res, next) => {
  try {
    if (req.user.role !== 'student') return res.status(403).json({ message: 'Only student accounts can change their email here.' });
    const newEmail = String(req.body.newEmail || '').trim().toLowerCase();
    const currentPassword = String(req.body.currentPassword || '');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) return res.status(400).json({ message: 'Enter a valid new email address.' });
    const [users] = await pool.execute('SELECT full_name AS fullName, email, password_hash FROM users WHERE id = ?', [req.user.id]);
    if (!users.length || !(await bcrypt.compare(currentPassword, users[0].password_hash))) return res.status(400).json({ message: 'Your current password is incorrect.' });
    if (newEmail === users[0].email) return res.status(400).json({ message: 'That is already your account email.' });
    const [existing] = await pool.execute('SELECT id FROM users WHERE email = ? AND id <> ?', [newEmail, req.user.id]);
    if (existing.length) return res.status(409).json({ message: 'That email address is already used by another account.' });
    const code = String(crypto.randomInt(100000, 1000000));
    const codeHash = crypto.createHash('sha256').update(`${req.user.id}:${newEmail}:${code}`).digest('hex');
    await pool.execute('UPDATE email_change_tokens SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL', [req.user.id]);
    const sent = await sendEmailChangeCode(users[0], newEmail, code);
    if (!sent) return res.status(503).json({ message: 'We could not send the verification code. Please try again later or ask a mentor to check email delivery.' });
    await pool.execute('INSERT INTO email_change_tokens (user_id, new_email, code_hash, expires_at) VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL 10 MINUTE))', [req.user.id, newEmail, codeHash]);
    res.json({ message: `A 6-digit verification code was sent to ${newEmail}. It expires in 10 minutes.`, newEmail });
  } catch (error) { next(error); }
});

app.post('/api/auth/change-email/confirm', requireAuth, async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    if (req.user.role !== 'student') return res.status(403).json({ message: 'Only student accounts can change their email here.' });
    const code = String(req.body.code || '').trim();
    if (!/^\d{6}$/.test(code)) return res.status(400).json({ message: 'Enter the 6-digit verification code.' });
    await connection.beginTransaction();
    const [tokens] = await connection.execute(`SELECT id, new_email AS newEmail, code_hash AS codeHash, attempts FROM email_change_tokens
      WHERE user_id = ? AND used_at IS NULL AND expires_at > NOW() ORDER BY created_at DESC LIMIT 1 FOR UPDATE`, [req.user.id]);
    if (!tokens.length) { await connection.rollback(); return res.status(400).json({ message: 'This verification code has expired. Request a new one.' }); }
    const token = tokens[0];
    const submittedHash = crypto.createHash('sha256').update(`${req.user.id}:${token.newEmail}:${code}`).digest('hex');
    if (!crypto.timingSafeEqual(Buffer.from(submittedHash), Buffer.from(token.codeHash))) {
      const attempts = Number(token.attempts) + 1;
      await connection.execute('UPDATE email_change_tokens SET attempts = ?, used_at = CASE WHEN ? >= 5 THEN NOW() ELSE used_at END WHERE id = ?', [attempts, attempts, token.id]);
      await connection.commit();
      return res.status(400).json({ message: attempts >= 5 ? 'Too many incorrect codes. Request a new code.' : `Incorrect code. ${5 - attempts} attempt${5 - attempts === 1 ? '' : 's'} remaining.` });
    }
    const [existing] = await connection.execute('SELECT id FROM users WHERE email = ? AND id <> ?', [token.newEmail, req.user.id]);
    if (existing.length) { await connection.rollback(); return res.status(409).json({ message: 'That email address is now used by another account. Request a code for a different email.' }); }
    await connection.execute('UPDATE users SET email = ?, updated_at = NOW() WHERE id = ?', [token.newEmail, req.user.id]);
    await connection.execute('UPDATE email_change_tokens SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL', [req.user.id]);
    await connection.commit();
    const updatedUser = { ...req.user, email: token.newEmail };
    res.json({ message: 'Email address changed successfully.', email: token.newEmail, token: await createToken(updatedUser, req.user) });
  } catch (error) { await connection.rollback(); next(error); }
  finally { connection.release(); }
});

app.patch('/api/admin/users/:id/password', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const password = String(req.body.password || '');
    if (password.length < 8) return res.status(400).json({ message: 'Temporary password must contain at least 8 characters.' });
    const [result] = await pool.execute("UPDATE users SET password_hash = ?, failed_login_attempts = 0, locked_until = NULL, must_change_password = TRUE WHERE id = ? AND role IN ('student','mentor')", [await bcrypt.hash(password, 12), req.params.id]);
    if (!result.affectedRows) return res.status(404).json({ message: 'Student or mentor account not found.' });
    res.json({ message: 'Temporary password saved and account unlocked.' });
  } catch (error) { next(error); }
});

app.get('/api/auth/me', requireAuth, async (req, res, next) => {
  try {
    const [rows] = await pool.execute('SELECT id, full_name AS fullName, email, phone, experience_level AS experienceLevel, learning_goal AS learningGoal, role, status, is_class_rep AS isClassRep, profile_picture AS profilePicture, must_change_password AS mustChangePassword, created_at AS createdAt FROM users WHERE id = ?', [req.user.id]);
    if (!rows.length) return res.status(404).json({ message: 'Account not found.' });
    res.json(rows[0]);
  } catch (error) { next(error); }
});

app.get('/api/admin/students', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const search = String(req.query.search || '').trim().slice(0, 100);
    const status = ['pending', 'approved', 'rejected', 'expelled'].includes(req.query.status) ? req.query.status : '';
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = 10;
    const where = ["role = 'student'"];
    const params = [];
    const cohort = String(req.query.cohort || '');
    if (cohort && !['B','C'].includes(cohort)) return res.status(400).json({message:'Choose Cohort B, C or all cohorts.'});
    if (cohort) { where.push('cohort = ?'); params.push(cohort); }
    if (status) { where.push('status = ?'); params.push(status); }
    if (search) {
      where.push('(full_name LIKE ? OR email LIKE ? OR phone LIKE ?)');
      const term = `%${search}%`;
      params.push(term, term, term);
    }
    const [totals] = await pool.execute("SELECT status, COUNT(*) AS count FROM users WHERE role = 'student'" + (cohort ? ' AND cohort = ?' : '') + ' GROUP BY status', cohort ? [cohort] : []);
    const [countRows] = await pool.execute(`SELECT COUNT(*) AS count FROM users WHERE ${where.join(' AND ')}`, params);
    const total = Number(countRows[0].count);
    const pages = Math.max(1, Math.ceil(total / limit));
    const currentPage = Math.min(page, pages);
    const offset = (currentPage - 1) * limit;
    const [students] = await pool.execute(
      `SELECT id, full_name AS fullName, first_name AS firstName, last_name AS lastName, email, phone, gender,
        country, state_city AS stateCity, employment_status AS employmentStatus, educational_level AS educationalLevel,
        course_choice AS courseChoice, learning_mode AS learningMode, tech_experience AS techExperience,
        experience_level AS experienceLevel, learning_goal AS learningGoal, cohort, application_fee AS applicationFee, offer_closes_at AS offerClosesAt, status, is_class_rep AS isClassRep, profile_picture AS profilePicture,
        rejection_reason AS rejectionReason, expelled_reason AS expelledReason, expelled_at AS expelledAt,
        created_at AS createdAt, updated_at AS updatedAt
       FROM users WHERE ${where.join(' AND ')}
       ORDER BY CASE status WHEN 'pending' THEN 1 WHEN 'approved' THEN 2 WHEN 'rejected' THEN 3 ELSE 4 END, created_at DESC LIMIT ${limit} OFFSET ${offset}`,
      params
    );
    const summary = { total: 0, pending: 0, approved: 0, rejected: 0, expelled: 0 };
    for (const row of totals) { summary[row.status] = Number(row.count); summary.total += Number(row.count); }
    res.json({ students, summary, pagination: { page: currentPage, pages, total, limit } });
  } catch (error) { next(error); }
});

app.get('/api/admin/students/export', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const search = String(req.query.search || '').trim().slice(0, 100);
    const status = ['pending', 'approved', 'rejected', 'expelled'].includes(req.query.status) ? req.query.status : '';
    const where = ["role = 'student'"];
    const params = [];
    const cohort = String(req.query.cohort || '');
    if (cohort && !['B','C'].includes(cohort)) return res.status(400).json({message:'Choose Cohort B, C or all cohorts.'});
    if (cohort) { where.push('cohort = ?'); params.push(cohort); }
    if (status) { where.push('status = ?'); params.push(status); }
    if (search) {
      where.push('(full_name LIKE ? OR email LIKE ? OR phone LIKE ?)');
      const term = `%${search}%`;
      params.push(term, term, term);
    }
    const [rows] = await pool.execute(
      `SELECT full_name, cohort, application_fee, offer_closes_at, email, phone, gender, country, state_city, employment_status, educational_level,
        course_choice, learning_mode, tech_experience, status, rejection_reason, expelled_reason, expelled_at, created_at
       FROM users WHERE ${where.join(' AND ')} ORDER BY created_at DESC`, params
    );
    const columns = ['full_name','cohort','application_fee','offer_closes_at','email','phone','gender','country','state_city','employment_status','educational_level','course_choice','learning_mode','tech_experience','status','rejection_reason','expelled_reason','expelled_at','created_at'];
    const csvCell = value => `"${String(value ?? '').replaceAll('"', '""')}"`;
    const csv = [columns.join(','), ...rows.map(row => columns.map(column => csvCell(row[column])).join(','))].join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="livingworth-applications-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(csv);
  } catch (error) { next(error); }
});

app.patch('/api/admin/students/:id/status', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const { status } = req.body;
    const rejectionReason = String(req.body.rejectionReason || '').trim().slice(0, 500);
    if (!['pending', 'approved', 'rejected'].includes(status)) return res.status(400).json({ message: 'Choose pending, approved or rejected.' });
    if (status === 'rejected' && !rejectionReason) return res.status(400).json({ message: 'Add a reason before rejecting this application.' });
    const [result] = await pool.execute(
      "UPDATE users SET status = ?, rejection_reason = ?, is_class_rep = CASE WHEN ? = 'approved' THEN is_class_rep ELSE FALSE END WHERE id = ? AND role = 'student'",
      [status, status === 'rejected' ? rejectionReason : null, status, req.params.id]
    );
    if (!result.affectedRows) return res.status(404).json({ message: 'Student not found.' });
    const [students] = await pool.execute("SELECT full_name AS fullName, email FROM users WHERE id = ?", [req.params.id]);
    if (students[0] && status !== 'pending') void sendApplicationDecision(students[0], status, rejectionReason);
    res.json({ message: `Student ${status}.` });
  } catch (error) { next(error); }
});

app.patch('/api/admin/students/:id/expel', requireAuth, requireAdmin, async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const studentId = Number.parseInt(req.params.id, 10);
    const reason = String(req.body.reason || '').trim().slice(0, 500);
    if (!studentId) return res.status(400).json({ message: 'Choose a valid student.' });
    if (!reason) return res.status(400).json({ message: 'Add a reason before expelling this student.' });
    await connection.beginTransaction();
    const [students] = await connection.execute(
      "SELECT full_name AS fullName, status FROM users WHERE id = ? AND role = 'student' FOR UPDATE",
      [studentId]
    );
    if (!students.length) {
      await connection.rollback();
      return res.status(404).json({ message: 'Student not found.' });
    }
    if (students[0].status !== 'approved') {
      await connection.rollback();
      return res.status(409).json({ message: 'Only an active student can be expelled.' });
    }
    await connection.execute(`UPDATE users SET status = 'expelled', expelled_reason = ?, expelled_at = CURRENT_TIMESTAMP, is_class_rep = FALSE,
      rejection_reason = NULL, session_version = session_version + 1, failed_login_attempts = 0,
      locked_until = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, [reason, studentId]);
    await connection.execute('UPDATE password_reset_tokens SET used_at = CURRENT_TIMESTAMP WHERE user_id = ? AND used_at IS NULL', [studentId]);
    await connection.execute('UPDATE email_change_tokens SET used_at = CURRENT_TIMESTAMP WHERE user_id = ? AND used_at IS NULL', [studentId]);
    await connection.commit();
    for (const socket of io.sockets.sockets.values()) {
      if (socket.user?.role === 'student' && Number(socket.user.id) === studentId) socket.disconnect(true);
    }
    res.json({ message: `${students[0].fullName} has been expelled. Login access and future notifications are blocked.` });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally {
    connection.release();
  }
});

app.patch('/api/admin/students/:id/reinstate', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const studentId = Number.parseInt(req.params.id, 10);
    if (!studentId) return res.status(400).json({ message: 'Choose a valid student.' });
    const [result] = await pool.execute(`UPDATE users SET status = 'approved', expelled_reason = NULL,
      expelled_at = NULL, probation_started_at=NULL,probation_due_at=NULL,probation_policy=NULL,probation_score=NULL,probation_checked_at=NULL, failed_login_attempts = 0, locked_until = NULL, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND role = 'student' AND status = 'expelled'`, [studentId]);
    if (!result.affectedRows) return res.status(404).json({ message: 'Expelled student not found.' });
    const [students] = await pool.execute('SELECT full_name AS fullName FROM users WHERE id = ?', [studentId]);
    res.json({ message: `${students[0]?.fullName || 'Student'} has been reinstated and can log in again.` });
  } catch (error) { next(error); }
});

app.delete('/api/admin/students/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const studentId = Number.parseInt(req.params.id, 10);
    if (!studentId) return res.status(400).json({ message: 'Choose a valid student.' });

    const [students] = await pool.execute(
      "SELECT full_name AS fullName FROM users WHERE id = ? AND role = 'student'",
      [studentId]
    );
    if (!students.length) return res.status(404).json({ message: 'Student not found.' });

    await pool.execute("DELETE FROM users WHERE id = ? AND role = 'student'", [studentId]);
    res.json({ message: `${students[0].fullName} and all linked student records were deleted.` });
  } catch (error) { next(error); }
});

registerStudentDirectoryRoutes(app, pool, requireAuth, requireStaff);

app.get('/api/admin/mentors', requireAuth, requireAdmin, async (_req, res, next) => {
  try {
    const [rows] = await pool.query("SELECT id, full_name AS fullName, email, phone, status, created_at AS createdAt FROM users WHERE role = 'mentor' ORDER BY created_at DESC");
    res.json(rows);
  } catch (error) { next(error); }
});

app.post('/api/admin/mentors', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const { fullName, email, phone = '', password } = req.body;
    if (!fullName?.trim() || !email?.trim() || !password) return res.status(400).json({ message: 'Name, email and temporary password are required.' });
    if (password.length < 8) return res.status(400).json({ message: 'Temporary password must contain at least 8 characters.' });
    const normalEmail = email.trim().toLowerCase();
    const passwordHash = await bcrypt.hash(password, 12);
    await pool.execute("INSERT INTO users (full_name, email, password_hash, phone, role, status) VALUES (?, ?, ?, ?, 'mentor', 'approved')", [fullName.trim(), normalEmail, passwordHash, phone.trim()]);
    res.status(201).json({ message: 'Mentor account created.' });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'An account already exists for this email.' });
    next(error);
  }
});

function validClassDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(date.getTime()) && [1, 3, 5].includes(date.getUTCDay());
}

function requireAttendanceManager(req, res, next) {
  if (['admin', 'mentor'].includes(req.user?.role) || (req.user?.role === 'student' && req.user?.isClassRep)) return next();
  return res.status(403).json({ message: 'Attendance marking access required.' });
}

app.patch('/api/admin/students/:id/class-rep', requireAuth, requireAdmin, async (req, res, next) => {
  const connection = await pool.getConnection();
  let transactionStarted = false;
  try {
    const studentId = Number.parseInt(req.params.id, 10);
    const enabled = req.body.enabled;
    if (!studentId || typeof enabled !== 'boolean') return res.status(400).json({ message: 'Choose a valid student and class-rep status.' });
    await connection.beginTransaction();
    transactionStarted = true;
    await connection.query('SELECT pg_advisory_xact_lock(1280067)');
    const [students] = await connection.execute("SELECT id, full_name AS fullName, is_class_rep AS isClassRep FROM users WHERE id=? AND role='student' AND status='approved' FOR UPDATE", [studentId]);
    if (!students.length) {
      await connection.rollback(); transactionStarted = false;
      return res.status(404).json({ message: 'Approved student not found.' });
    }
    if (enabled && !students[0].isClassRep) {
      const [counts] = await connection.query("SELECT COUNT(*) AS count FROM users WHERE role='student' AND status='approved' AND is_class_rep=TRUE");
      if (Number(counts[0].count) >= getAcademySettings().classRepLimit) {
        await connection.rollback(); transactionStarted = false;
        return res.status(409).json({ message: `You can appoint a maximum of ${getAcademySettings().classRepLimit} class representatives.` });
      }
    }
    await connection.execute("UPDATE users SET is_class_rep=? WHERE id=? AND role='student'", [enabled, studentId]);
    await connection.commit();
    transactionStarted = false;
    logger.info(enabled ? 'class_rep_appointed' : 'class_rep_removed', { studentId, userId: req.user.id });
    res.json({ isClassRep: enabled, message: `${students[0].fullName} ${enabled ? 'is now a class representative' : 'is no longer a class representative'}.` });
  } catch (error) {
    if (transactionStarted) await connection.rollback();
    next(error);
  } finally { connection.release(); }
});

app.get('/api/staff/attendance', requireAuth, requireAttendanceManager, async (req, res, next) => {
  try {
    const date = String(req.query.date || '');
    if (!validClassDate(date)) return res.status(400).json({ message: 'Choose a Monday, Wednesday or Friday.' });
    const [rows] = await pool.execute(
      `SELECT u.id AS studentId, u.full_name AS fullName, u.email,
              a.status, COALESCE(a.note, '') AS note, a.marked_at AS markedAt
       FROM users u
       LEFT JOIN attendance a ON a.student_id = u.id AND a.session_date = ?
       WHERE u.role = 'student' AND u.status = 'approved'
       ORDER BY u.full_name`,
      [date]
    );
    res.json({ date, records: rows });
  } catch (error) { next(error); }
});

app.put('/api/staff/attendance', requireAuth, requireAttendanceManager, async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const { date, records } = req.body;
    if (!validClassDate(date)) return res.status(400).json({ message: 'Attendance can only be marked for Monday, Wednesday or Friday.' });
    if (!Array.isArray(records) || !records.length) return res.status(400).json({ message: 'Add at least one attendance record.' });
    await connection.beginTransaction();
    for (const record of records) {
      if (!['present', 'late', 'absent', 'excused'].includes(record.status)) throw new Error('Every student needs a valid attendance status.');
      const [student] = await connection.execute("SELECT id FROM users WHERE id = ? AND role = 'student' AND status = 'approved'", [record.studentId]);
      if (!student.length) throw new Error('One of the selected students is not an approved learner.');
      await connection.execute(
        `INSERT INTO attendance (student_id, session_date, status, note, marked_by)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (student_id, session_date) DO UPDATE SET status = EXCLUDED.status, note = EXCLUDED.note,
           marked_by = EXCLUDED.marked_by, marked_at = CURRENT_TIMESTAMP`,
        [record.studentId, date, record.status, String(record.note || '').trim().slice(0, 255), req.user.id]
      );
    }
    await connection.commit();
    for (const record of records.filter(item => item.status === 'absent')) {
      await notifyUser(pool, record.studentId, { title: 'Attendance update', message: `You were marked absent for the class on ${date}. Contact your mentor if this needs to be corrected.`, category: 'attendance', actionTarget: 'Attendance' });
    }
    res.json({ message: `Attendance saved for ${date}.` });
  } catch (error) {
    await connection.rollback();
    if (error.message.includes('valid attendance') || error.message.includes('approved learner')) return res.status(400).json({ message: error.message });
    next(error);
  } finally { connection.release(); }
});

app.get('/api/student/attendance', requireAuth, async (req, res, next) => {
  try {
    if (req.user.role !== 'student') return res.status(403).json({ message: 'Student access required.' });
    const [records] = await pool.execute(
      `SELECT held.session_date AS "sessionDate", COALESCE(a.status,'not_recorded') AS status,
        COALESCE(a.note,CASE WHEN a.id IS NULL THEN 'Attendance not recorded' ELSE '' END) AS note,
        a.marked_at AS "markedAt", (a.id IS NOT NULL) AS "attendanceRecorded"
       FROM (SELECT DISTINCT session_date FROM attendance WHERE status IN ('present','late')) held
       LEFT JOIN attendance a ON a.session_date=held.session_date AND a.student_id=?
       ORDER BY held.session_date DESC`,
      [req.user.id]
    );
    const counted = records.filter(record => !['excused','not_recorded'].includes(record.status));
    const attended = counted.filter(record => ['present', 'late'].includes(record.status)).length;
    const notRecorded = records.filter(record => record.status === 'not_recorded').length;
    res.json({ records, summary: { attended, total: counted.length, notRecorded, percentage: counted.length ? Math.round((attended / counted.length) * 100) : 0 } });
  } catch (error) { next(error); }
});

function validDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value || '') && !Number.isNaN(new Date(`${value}T12:00:00Z`).getTime());
}

function currentWeekDates() {
  const today = new Date();
  const day = today.getUTCDay();
  const monday = new Date(today);
  monday.setUTCDate(today.getUTCDate() - ((day + 6) % 7));
  const wednesday = new Date(monday);
  wednesday.setUTCDate(monday.getUTCDate() + 2);
  return {
    monday: monday.toISOString().slice(0, 10),
    wednesday: wednesday.toISOString().slice(0, 10),
    canWarn: today >= wednesday
  };
}

async function attendanceReport(query) {
  const from = String(query.from || '');
  const to = String(query.to || '');
  if (!validDate(from) || !validDate(to) || from > to) throw new Error('Choose a valid attendance date range.');
  const studentId = Number.parseInt(query.studentId, 10) || 0;
  const status = ['present', 'late', 'absent', 'excused', 'not_recorded'].includes(query.status) ? query.status : '';
  const where = ["u.role = 'student'", "u.status = 'approved'", 'held.session_date BETWEEN ? AND ?'];
  const params = [from, to];
  if (studentId) { where.push('u.id = ?'); params.push(studentId); }
  if (status === 'not_recorded') where.push('a.id IS NULL');
  else if (status) { where.push('a.status = ?'); params.push(status); }
  const [records] = await pool.execute(
    `SELECT u.id AS "studentId", u.full_name AS "fullName", u.email, held.session_date AS "sessionDate",
      COALESCE(a.status,'not_recorded') AS status,
      COALESCE(a.note,CASE WHEN a.id IS NULL THEN 'Attendance not recorded' ELSE '' END) AS note,
      a.marked_at AS "markedAt"
     FROM users u CROSS JOIN (SELECT DISTINCT session_date FROM attendance WHERE status IN ('present','late')) held
     LEFT JOIN attendance a ON a.student_id=u.id AND a.session_date=held.session_date
     WHERE ${where.join(' AND ')} ORDER BY held.session_date DESC, u.full_name`, params
  );
  const aggregateWhere = ['u.role = \'student\'', "u.status = 'approved'"];
  const aggregateParams = [from, to];
  if (studentId) { aggregateWhere.push('u.id = ?'); aggregateParams.push(studentId); }
  const [students] = await pool.execute(
    `SELECT u.id AS studentId, u.full_name AS fullName, u.email,
      SUM(a.status = 'present') AS present, SUM(a.status = 'late') AS late,
      SUM(a.status = 'absent') AS absent, SUM(a.status = 'excused') AS excused,
      SUM(a.status <> 'excused') AS counted, SUM(a.status IN ('present','late')) AS attended
     FROM users u LEFT JOIN attendance a ON a.student_id = u.id AND a.session_date BETWEEN ? AND ?
     WHERE ${aggregateWhere.join(' AND ')} GROUP BY u.id ORDER BY u.full_name`, aggregateParams
  );
  const [heldRows] = await pool.execute(`SELECT COUNT(DISTINCT session_date) AS count FROM attendance
    WHERE status IN ('present','late') AND session_date BETWEEN ? AND ?`, [from, to]);
  const heldSessions = Number(heldRows[0]?.count || 0);
  const week = currentWeekDates();
  const [warnings] = week.canWarn ? await pool.execute(
    `SELECT student_id AS studentId FROM attendance WHERE session_date IN (?, ?) AND status = 'absent'
     GROUP BY student_id HAVING COUNT(DISTINCT session_date) = 2`, [week.monday, week.wednesday]
  ) : [[]];
  const warningIds = new Set(warnings.map(row => row.studentId));
  const studentSummaries = students.map(row => ({
    ...row,
    present: Number(row.present || 0), late: Number(row.late || 0), absent: Number(row.absent || 0),
    excused: Number(row.excused || 0), counted: Number(row.counted || 0), attended: Number(row.attended || 0),
    notRecorded: Math.max(0, heldSessions - Number(row.present || 0) - Number(row.late || 0) - Number(row.absent || 0) - Number(row.excused || 0)),
    percentage: Number(row.counted) ? Math.round((Number(row.attended) / Number(row.counted)) * 100) : 0,
    warning: warningIds.has(row.studentId)
  }));
  const summary = records.reduce((result, record) => {
    result.total += 1;
    result[record.status] += 1;
    return result;
  }, { total: 0, present: 0, late: 0, absent: 0, excused: 0, not_recorded: 0 });
  return { records, students: studentSummaries, summary, range: { from, to }, warningWeek: week };
}

app.get('/api/staff/attendance/report', requireAuth, requireStaff, async (req, res, next) => {
  try { res.json(await attendanceReport(req.query)); }
  catch (error) {
    if (error.message.includes('date range')) return res.status(400).json({ message: error.message });
    next(error);
  }
});

app.get('/api/staff/attendance/export', requireAuth, requireStaff, async (req, res, next) => {
  try {
    const report = await attendanceReport(req.query);
    const columns = ['fullName', 'email', 'sessionDate', 'status', 'note', 'markedAt'];
    const csvCell = value => `"${String(value ?? '').replaceAll('"', '""')}"`;
    const csv = [columns.join(','), ...report.records.map(row => columns.map(column => csvCell(row[column])).join(','))].join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="livingworth-attendance-${report.range.from}-to-${report.range.to}.csv"`);
    res.send(csv);
  } catch (error) {
    if (error.message.includes('date range')) return res.status(400).json({ message: error.message });
    next(error);
  }
});

registerQuizRoutes(app, pool, requireAuth, requireStaff, io);
registerProbationRoutes(app,pool,requireAuth,requireAdmin);
registerLearningRoutes(app, pool, requireAuth, requireStaff);
registerProjectRoutes(app, pool, requireAuth, requireStaff);
registerClassActivityRoutes(app, pool, requireAuth, requireStaff);
registerMobileUpdateRoutes(app);
registerMaterialExportRoutes(app, pool, requireAuth, requireStaff);
registerAnnouncementRoutes(app, pool, requireAuth, requireStaff);
registerAnalyticsRoutes(app, pool, requireAuth, requireStaff);
registerLearnerProfileRoutes(app, pool, requireAuth, requireStaff);
registerProfileChangeRoutes(app, pool, requireAuth, requireAdmin);
registerNotificationRoutes(app, pool, requireAuth);
registerCalendarRoutes(app, pool, requireAuth);
registerPushRoutes(app, pool, requireAuth, requireAdmin);
registerStoryRoutes(app, pool, requireAuth, requireStaff);
registerCertificateRoutes(app, pool, requireAuth, requireStaff);
registerLiveClassRoutes(app, pool, requireAuth, requireStaff);
configureQuizSockets(io, pool, verifyToken);

app.post('/api/client-logs', (req, res) => {
  const level = ['warn', 'error'].includes(req.body?.level) ? req.body.level : 'error';
  logger[level]('frontend_error', {
    requestId: req.requestId,
    message: String(req.body?.message || 'Unknown frontend error').slice(0, 1000),
    source: String(req.body?.source || '').slice(0, 200),
    line: Number(req.body?.line || 0) || null,
    column: Number(req.body?.column || 0) || null,
    pathname: String(req.body?.pathname || '').slice(0, 300),
    userAgent: String(req.headers['user-agent'] || '').slice(0, 300)
  });
  res.status(202).json({ received: true, requestId: req.requestId });
});

app.post('/api/enquiries', async (req, res, next) => {
  try {
    const { name, email, message } = req.body;
    if (!name?.trim() || !email?.trim() || !message?.trim()) {
      return res.status(400).json({ message: 'Name, email and message are required.' });
    }
    const [result] = await pool.execute(
      'INSERT INTO enquiries (name, email, message) VALUES (?, ?, ?)',
      [name.trim(), email.trim(), message.trim()]
    );
    res.status(201).json({ id: result.insertId, message: 'Thank you. We will contact you soon.' });
  } catch (error) {
    next(error);
  }
});

app.use((error, req, res, _next) => {
  logger.error('unhandled_error', { requestId: req.requestId, method: req.method, path: req.path, userId: req.user?.id || null, error });
  if (error.code === 'LIMIT_FILE_SIZE') return res.status(400).json({ message: 'The file is larger than 10 MB.' });
  if (error.message?.startsWith('Upload a PDF')) return res.status(400).json({ message: error.message });
  res.status(500).json({ message: 'Something went wrong.' });
});

async function start() {
  await ensurePostgresSchema(pool);
  await loadAcademySettings(pool);
  await regradeShortAnswers(pool);
  await pool.execute(`INSERT INTO courses (title, description, duration, level)
    VALUES ('DevOps Engineering', 'Practical DevOps training from foundations to production delivery.', '14 weeks', 'Beginner–Intermediate')
    ON CONFLICT (title) DO UPDATE SET duration = EXCLUDED.duration`);
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (adminEmail && adminPassword) {
    const passwordHash = await bcrypt.hash(adminPassword, 12);
    await pool.execute(`INSERT INTO users (full_name, email, password_hash, role, status, must_change_password)
      VALUES ('Livingworth Administrator', ?, ?, 'admin', 'approved', TRUE)
      ON CONFLICT (email) DO UPDATE SET role = 'admin', status = 'approved'`, [adminEmail, passwordHash]);
  }
  const mentorEmail = process.env.MENTOR_EMAIL?.trim().toLowerCase();
  const mentorPassword = process.env.MENTOR_PASSWORD;
  if (mentorEmail && mentorPassword) {
    const passwordHash = await bcrypt.hash(mentorPassword, 12);
    await pool.execute(
      `INSERT INTO users (full_name, email, password_hash, role, status)
       VALUES (?, ?, ?, 'mentor', 'approved')
       ON CONFLICT (email) DO UPDATE SET role = 'mentor', status = 'approved'`,
      [process.env.MENTOR_NAME?.trim() || 'Livingworth Mentor', mentorEmail, passwordHash]
    );
  }
  startReminderScheduler(pool);
  startPushWorker(pool);
  startLiveClassAttendanceScheduler(pool);
  httpServer.listen(port, '0.0.0.0', () => {logger.info('server_started', { port });startProbationScheduler(pool,io);startMissingWorkAlerts(pool,httpServer);});
}

start().catch((error) => { logger.error('server_start_failed', { error }); process.exit(1); });
