const crypto = require('node:crypto');
const users = require('../config/dashboardUsers');

const COOKIE_NAME = 'delight.sid';
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const sessions = new Map();
const loginAttempts = new Map();
const SALES_TARGETS = new Map([
  ['rahul', 72000000],
  ['rachna', 12000000],
  ['pagati', 12000000],
  ['sohail', 14400000]
]);
const DEFAULT_SALES_TARGET = 310000000;

function publicUser(user) {
  return { username: user.username, role: user.role };
}

function cookieValue(req, name) {
  const prefix = `${name}=`;
  const item = String(req.headers.cookie || '').split(';').map((value) => value.trim()).find((value) => value.startsWith(prefix));
  if (!item) return '';
  try { return decodeURIComponent(item.slice(prefix.length)); } catch { return ''; }
}

function sessionCookie(req, value, maxAgeSeconds = SESSION_TTL_MS / 1000) {
  const secure = req.secure || String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https';
  return [`${COOKIE_NAME}=${encodeURIComponent(value)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAgeSeconds}`, ...(secure ? ['Secure'] : [])].join('; ');
}

function loadSession(req, _res, next) {
  const sessionId = cookieValue(req, COOKIE_NAME);
  const session = sessions.get(sessionId);
  if (session && session.expiresAt > Date.now()) {
    session.expiresAt = Date.now() + SESSION_TTL_MS;
    req.user = session.user;
    req.sessionId = sessionId;
  } else if (sessionId) {
    sessions.delete(sessionId);
  }
  next();
}

function requireAuth(req, res, next) {
  if (req.user) return next();
  res.status(401).json({ error: 'Sign in to access the dashboard.' });
}

function requirePageAuth(req, res, next) {
  if (req.user) return next();
  res.redirect(`/login?next=${encodeURIComponent(req.originalUrl || '/')}`);
}

function isRateLimited(ip) {
  const now = Date.now();
  const attempts = (loginAttempts.get(ip) || []).filter((time) => now - time < 15 * 60 * 1000);
  loginAttempts.set(ip, attempts);
  return attempts.length >= 8;
}

function recordFailedLogin(ip) {
  const now = Date.now();
  const attempts = (loginAttempts.get(ip) || []).filter((time) => now - time < 15 * 60 * 1000);
  attempts.push(now);
  loginAttempts.set(ip, attempts);
}

function login(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  if (isRateLimited(ip)) return res.status(429).json({ error: 'Too many sign-in attempts. Try again in 15 minutes.' });

  const username = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '');
  const user = users.get(username.toLocaleLowerCase('en-IN'));
  const actualHash = crypto.scryptSync(password, user?.salt || 'invalid-user-salt', 64);
  const expectedHash = Buffer.from(user?.passwordHash || '0'.repeat(128), 'hex');
  const matches = crypto.timingSafeEqual(actualHash, expectedHash);
  if (!user || !matches) {
    recordFailedLogin(ip);
    return res.status(401).json({ error: 'Username or password is incorrect.' });
  }

  loginAttempts.delete(ip);
  const sessionId = crypto.randomBytes(32).toString('base64url');
  sessions.set(sessionId, { user, expiresAt: Date.now() + SESSION_TTL_MS });
  res.setHeader('Set-Cookie', sessionCookie(req, sessionId));
  res.json({ ok: true, user: publicUser(user) });
}

function me(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ user: req.user ? publicUser(req.user) : null });
}

function logout(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.sessionId) sessions.delete(req.sessionId);
  res.setHeader('Set-Cookie', sessionCookie(req, '', 0));
  res.json({ ok: true });
}

function restrictPayload(data, user) {
  const salesTarget = SALES_TARGETS.get(String(user?.username || '').toLocaleLowerCase('en-IN')) || DEFAULT_SALES_TARGET;
  if (!user || user.role === 'admin') return { ...data, salesTarget };
  const allowed = new Set((user.salespeople || []).map((name) => name.toLocaleLowerCase('en-IN')));
  const records = data.records.filter((row) => allowed.has(String(row.salesperson || '').toLocaleLowerCase('en-IN')));
  const visibleProducts = new Set(records.map((row) => String(row.product || '').trim().toLocaleLowerCase('en-IN')).filter(Boolean));
  const visibleCustomers = new Set(records.map((row) => String(row.customer || '').trim().toLocaleLowerCase('en-IN')).filter(Boolean));
  const visibleStates = new Set(records.map((row) => String(row.state || '').trim().toLocaleLowerCase('en-IN')).filter(Boolean));
  const visibleCategories = new Set(records.map((row) => String(row.category || '').trim().toLocaleLowerCase('en-IN')).filter(Boolean));
  const visibleDistributors = new Set(records.map((row) => String(row.distributor || row.customer || '').trim().toLocaleLowerCase('en-IN')).filter(Boolean));
  return {
    ...data,
    records,
    salesTarget,
    focusedProducts: (data.focusedProducts || []).filter((name) => visibleProducts.has(String(name).trim().toLocaleLowerCase('en-IN'))),
    focusedCustomers: (data.focusedCustomers || []).filter((name) => visibleCustomers.has(String(name).trim().toLocaleLowerCase('en-IN'))),
    focusedStates: (data.focusedStates || []).filter((name) => visibleStates.has(String(name).trim().toLocaleLowerCase('en-IN'))),
    focusedCategories: (data.focusedCategories || []).filter((name) => visibleCategories.has(String(name).trim().toLocaleLowerCase('en-IN'))),
    focusedExistingDistributors: (data.focusedExistingDistributors || []).filter((name) => visibleDistributors.has(String(name).trim().toLocaleLowerCase('en-IN'))),
    focusedTargetDistributors: (data.focusedTargetDistributors || []).filter((name) => visibleDistributors.has(String(name).trim().toLocaleLowerCase('en-IN'))),
    issues: {}
  };
}

module.exports = { loadSession, requireAuth, requirePageAuth, login, me, logout, restrictPayload };
