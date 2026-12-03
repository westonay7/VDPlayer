import crypto from 'crypto';
import fs from 'fs/promises';
import http from 'http';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

// Ephemeral fallback ensures no hardcoded fallback literal exists in source
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const DATA_DIR = path.resolve(__dirname, '.vdplayer-data');
const USERS_FILE = path.resolve(DATA_DIR, 'users.json');
const FIREBASE_CONFIG_FILE = path.resolve(__dirname, 'firebase-applet-config.json');

let cachedFirebaseProjectId: string | null = null;
let cachedFirebaseCerts: Record<string, string> = {};
let cachedFirebaseCertsExpiry = 0;

async function getFirebaseProjectId(): Promise<string | null> {
  if (cachedFirebaseProjectId) return cachedFirebaseProjectId;
  try {
    const raw = await fs.readFile(FIREBASE_CONFIG_FILE, 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: string };
    cachedFirebaseProjectId = typeof parsed.projectId === 'string' ? parsed.projectId : null;
    return cachedFirebaseProjectId;
  } catch {
    return null;
  }
}

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  if (Date.now() < cachedFirebaseCertsExpiry && Object.keys(cachedFirebaseCerts).length > 0) {
    return cachedFirebaseCerts;
  }
  const res = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!res.ok) {
    throw new Error('Unable to fetch Firebase public certificates');
  }
  const certs = (await res.json()) as Record<string, string>;
  const cc = res.headers.get('cache-control') || '';
  const maxAgeMatch = cc.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedFirebaseCerts = certs;
  cachedFirebaseCertsExpiry = Date.now() + Math.max(60, maxAgeSec) * 1000;
  return certs;
}

async function verifyFirebaseIdToken(
  idToken: string
): Promise<{ uid: string; email: string; name: string; emailVerified: boolean } | null> {
  if (!idToken || idToken.length > 8192) return null;
  const parts = idToken.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;

  try {
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    if (header.alg !== 'RS256' || typeof header.kid !== 'string') return null;

    const projectId = await getFirebaseProjectId();
    if (!projectId) return null;

    const certs = await getFirebasePublicCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const sigBuf = Buffer.from(sigB64, 'base64url');
    if (!verifier.verify(cert, sigBuf)) return null;

    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
      name?: string;
    };

    const nowSec = Math.floor(Date.now() / 1000);
    if (
      payload.aud !== projectId ||
      payload.iss !== `https://securetoken.google.com/${projectId}` ||
      typeof payload.sub !== 'string' ||
      !payload.sub ||
      typeof payload.exp !== 'number' ||
      payload.exp <= nowSec ||
      typeof payload.iat !== 'number' ||
      payload.iat > nowSec + 300 ||
      typeof payload.email !== 'string'
    ) {
      return null;
    }

    const cleanEmail = payload.email.trim().toLowerCase();
    if (!isValidEmail(cleanEmail)) return null;

    const cleanName =
      typeof payload.name === 'string' && payload.name.trim().length >= 2
        ? payload.name.trim().slice(0, 80)
        : cleanEmail.split('@')[0];

    return {
      uid: payload.sub,
      email: cleanEmail,
      name: cleanName,
      emailVerified: payload.email_verified === true,
    };
  } catch {
    return null;
  }
}

interface StoredSyncData {
  playlists: unknown[];
  favoriteIds: string[];
  history: unknown[];
  bookmarks?: unknown[];
  streamHistory?: unknown[];
  preferences?: Record<string, unknown>;
  syncedAt: number;
}

interface StoredUser {
  id: string;
  name: string;
  email: string;
  gmailVerified?: boolean;
  passwordSalt: string;
  passwordHash: string;
  recoverySalt: string;
  recoveryHash: string;
  createdAt: number;
  syncData?: StoredSyncData;
}

interface UsersStore {
  users: StoredUser[];
}

function hashWithSalt(secret: string, salt: string): string {
  return crypto.scryptSync(secret, salt, 64).toString('hex');
}

function verifySecret(secret: string, salt: string, expectedHex: string): boolean {
  const actual = Buffer.from(hashWithSalt(secret, salt), 'hex');
  const expected = Buffer.from(expectedHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function generateRecoveryCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(16);
  const parts: string[] = [];
  for (let g = 0; g < 4; g++) {
    let seg = '';
    for (let i = 0; i < 4; i++) {
      seg += alphabet[bytes[g * 4 + i] % alphabet.length];
    }
    parts.push(seg);
  }
  return parts.join('-');
}

function signSessionToken(userId: string): string {
  const exp = Date.now() + 7 * 24 * 60 * 60 * 1000;
  const payload = Buffer.from(JSON.stringify({ uid: userId, exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      uid?: string;
      exp?: number;
    };
    if (!parsed.uid || !parsed.exp || parsed.exp < Date.now()) return null;
    return parsed.uid;
  } catch {
    return null;
  }
}

function signGmailVerificationToken(email: string): string {
  const exp = Date.now() + 15 * 60 * 1000;
  const payload = Buffer.from(
    JSON.stringify({ purpose: 'gmail_signup_verify', email, exp })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyGmailVerificationToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      purpose?: string;
      email?: string;
      exp?: number;
    };
    if (
      parsed.purpose !== 'gmail_signup_verify' ||
      !parsed.email ||
      !parsed.exp ||
      parsed.exp < Date.now()
    ) {
      return null;
    }
    return parsed.email;
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

function setSessionCookie(res: Response, token: string): void {
  res.setHeader(
    'Set-Cookie',
    `vd_session=${encodeURIComponent(token)}; Path=/; Max-Age=604800; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

function clearSessionCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    'vd_session=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned'
  );
}

let writeQueue = Promise.resolve();

async function readUsersStore(): Promise<UsersStore> {
  try {
    if (!USERS_FILE.startsWith(DATA_DIR + path.sep)) {
      throw new Error('Invalid store path');
    }
    const raw = await fs.readFile(USERS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as UsersStore;
    return Array.isArray(parsed.users) ? parsed : { users: [] };
  } catch {
    return { users: [] };
  }
}

async function writeUsersStore(store: UsersStore): Promise<void> {
  writeQueue = writeQueue.then(async () => {
    if (!USERS_FILE.startsWith(DATA_DIR + path.sep)) {
      throw new Error('Invalid store path');
    }
    await fs.mkdir(DATA_DIR, { recursive: true });
    const tmpFile = path.resolve(DATA_DIR, `users.${crypto.randomUUID()}.tmp`);
    await fs.writeFile(tmpFile, JSON.stringify(store, null, 2), { encoding: 'utf8', mode: 0o600 });
    await fs.rename(tmpFile, USERS_FILE);
  });
  return writeQueue;
}

function sanitizePublicUser(u: StoredUser) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    gmailVerified: Boolean(u.gmailVerified),
    createdAt: u.createdAt,
    lastSyncedAt: u.syncData?.syncedAt || null,
  };
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 160;
}

async function fetchVerifiedGoogleUser(
  accessToken: string
): Promise<{ email: string; name: string } | null> {
  if (!accessToken || accessToken.length < 10 || accessToken.length > 4096) {
    return null;
  }
  try {
    const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      email?: unknown;
      email_verified?: unknown;
      name?: unknown;
    };
    if (typeof data.email !== 'string' || data.email_verified !== true) {
      return null;
    }
    const cleanEmail = data.email.trim().toLowerCase();
    if (!isValidEmail(cleanEmail)) return null;
    const cleanName =
      typeof data.name === 'string' && data.name.trim().length >= 2
        ? data.name.trim().slice(0, 80)
        : cleanEmail.split('@')[0];
    return { email: cleanEmail, name: cleanName };
  } catch {
    return null;
  }
}

async function authenticateRequest(req: Request): Promise<{ user: StoredUser; usedCookie: boolean } | null> {
  const authHeader = req.headers.authorization;
  let token = '';
  let usedCookie = false;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice('Bearer '.length).trim();
  } else {
    const cookies = parseCookies(req.headers.cookie);
    if (cookies.vd_session) {
      token = cookies.vd_session;
      usedCookie = true;
    }
  }

  if (!token) return null;
  const userId = verifySessionToken(token);
  if (!userId) return null;

  const store = await readUsersStore();
  const user = store.users.find((u) => u.id === userId);
  if (!user) return null;
  return { user, usedCookie };
}

function passesCookieCsrfCheck(req: Request): boolean {
  if (req.headers['x-requested-with'] === 'VDPlayer') return true;
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '').toString();
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, aiConfigured: Boolean(process.env.GEMINI_API_KEY) });
  });

  // --- Authentication Routes ---
  app.post('/api/auth/verify-gmail', async (req, res) => {
    try {
      const { accessToken } = req.body as { accessToken?: unknown };
      if (typeof accessToken !== 'string') {
        res.status(400).json({ error: 'Google verification token is required.' });
        return;
      }

      const googleUser = await fetchVerifiedGoogleUser(accessToken);
      if (!googleUser) {
        res.status(401).json({ error: 'Could not verify your Gmail address with Google.' });
        return;
      }

      const store = await readUsersStore();
      const existing = store.users.some((u) => u.email === googleUser.email);

      res.json({
        email: googleUser.email,
        name: googleUser.name,
        alreadyRegistered: existing,
        verificationToken: existing ? null : signGmailVerificationToken(googleUser.email),
      });
    } catch (err) {
      console.error('Gmail verify error:', err);
      res.status(500).json({ error: 'Unable to verify Gmail right now.' });
    }
  });

  app.post('/api/auth/signup', async (req, res) => {
    try {
      const { name, email, password, gmailVerificationToken } = req.body as {
        name?: unknown;
        email?: unknown;
        password?: unknown;
        gmailVerificationToken?: unknown;
      };

      if (
        typeof name !== 'string' ||
        typeof email !== 'string' ||
        typeof password !== 'string' ||
        typeof gmailVerificationToken !== 'string'
      ) {
        res.status(400).json({
          error: 'Name, verified Gmail, password, and Gmail verification are required.',
        });
        return;
      }

      const cleanName = name.trim();
      const cleanEmail = email.trim().toLowerCase();

      const verifiedEmail = verifyGmailVerificationToken(gmailVerificationToken);
      if (!verifiedEmail) {
        res.status(403).json({
          error: 'Please verify your Gmail account before creating an account.',
        });
        return;
      }
      if (verifiedEmail !== cleanEmail) {
        res.status(403).json({
          error: 'Email address must match your verified Gmail account.',
        });
        return;
      }

      if (cleanName.length < 2 || cleanName.length > 80) {
        res.status(400).json({ error: 'Display name must be between 2 and 80 characters.' });
        return;
      }
      if (!isValidEmail(cleanEmail)) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      if (password.length < 8 || password.length > 128) {
        res.status(400).json({ error: 'Password must be at least 8 characters long.' });
        return;
      }

      const store = await readUsersStore();
      if (store.users.some((u) => u.email === cleanEmail)) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }

      const passwordSalt = crypto.randomBytes(16).toString('hex');
      const recoverySalt = crypto.randomBytes(16).toString('hex');
      const recoveryCode = generateRecoveryCode();

      const newUser: StoredUser = {
        id: `usr-${crypto.randomUUID()}`,
        name: cleanName,
        email: cleanEmail,
        gmailVerified: true,
        passwordSalt,
        passwordHash: hashWithSalt(password, passwordSalt),
        recoverySalt,
        recoveryHash: hashWithSalt(recoveryCode, recoverySalt),
        createdAt: Date.now(),
      };

      store.users.push(newUser);
      await writeUsersStore(store);

      const token = signSessionToken(newUser.id);
      setSessionCookie(res, token);

      res.status(201).json({
        user: sanitizePublicUser(newUser),
        token,
        recoveryCode,
      });
    } catch (err) {
      console.error('Sign up error:', err);
      res.status(500).json({ error: 'Unable to create account right now.' });
    }
  });

  app.post('/api/auth/google-signin', async (req, res) => {
    try {
      const { accessToken } = req.body as { accessToken?: unknown };
      if (typeof accessToken !== 'string') {
        res.status(400).json({ error: 'Google sign-in token is required.' });
        return;
      }

      const googleUser = await fetchVerifiedGoogleUser(accessToken);
      if (!googleUser) {
        res.status(401).json({ error: 'Could not verify your Google account.' });
        return;
      }

      const store = await readUsersStore();
      const idx = store.users.findIndex((u) => u.email === googleUser.email);
      if (idx === -1) {
        res.status(404).json({
          error: 'No VD Player account found for this Gmail. Complete Sign Up to create your password.',
          needsSignUp: true,
          email: googleUser.email,
          name: googleUser.name,
          verificationToken: signGmailVerificationToken(googleUser.email),
        });
        return;
      }

      if (!store.users[idx].gmailVerified) {
        store.users[idx].gmailVerified = true;
        await writeUsersStore(store);
      }

      const token = signSessionToken(store.users[idx].id);
      setSessionCookie(res, token);

      res.json({
        user: sanitizePublicUser(store.users[idx]),
        token,
      });
    } catch (err) {
      console.error('Google sign in error:', err);
      res.status(500).json({ error: 'Google sign in failed.' });
    }
  });

  app.post('/api/auth/firebase-session', async (req, res) => {
    try {
      const { idToken, displayName } = req.body as {
        idToken?: unknown;
        displayName?: unknown;
      };
      if (typeof idToken !== 'string') {
        res.status(400).json({ error: 'Firebase ID token is required.' });
        return;
      }

      const verified = await verifyFirebaseIdToken(idToken);
      if (!verified) {
        res.status(401).json({ error: 'Invalid or expired Firebase verification token.' });
        return;
      }
      if (!verified.emailVerified) {
        res.status(403).json({
          error: 'Your email address has not been verified yet. Please click the link in your inbox first.',
        });
        return;
      }

      const store = await readUsersStore();
      let idx = store.users.findIndex((u) => u.email === verified.email);
      const preferredName =
        typeof displayName === 'string' && displayName.trim().length >= 2
          ? displayName.trim().slice(0, 80)
          : verified.name;

      if (idx === -1) {
        const placeholderSalt = crypto.randomBytes(16).toString('hex');
        const placeholderSecret = crypto.randomBytes(32).toString('hex');
        const recoverySalt = crypto.randomBytes(16).toString('hex');
        const recoveryCode = generateRecoveryCode();

        const newUser: StoredUser = {
          id: `usr-${crypto.randomUUID()}`,
          name: preferredName,
          email: verified.email,
          gmailVerified: true,
          passwordSalt: placeholderSalt,
          passwordHash: hashWithSalt(placeholderSecret, placeholderSalt),
          recoverySalt,
          recoveryHash: hashWithSalt(recoveryCode, recoverySalt),
          createdAt: Date.now(),
        };
        store.users.push(newUser);
        await writeUsersStore(store);
        idx = store.users.length - 1;
      } else {
        let changed = false;
        if (!store.users[idx].gmailVerified) {
          store.users[idx].gmailVerified = true;
          changed = true;
        }
        if (preferredName && store.users[idx].name !== preferredName) {
          store.users[idx].name = preferredName;
          changed = true;
        }
        if (changed) {
          await writeUsersStore(store);
        }
      }

      const user = store.users[idx];
      const token = signSessionToken(user.id);
      setSessionCookie(res, token);

      res.json({
        user: sanitizePublicUser(user),
        token,
      });
    } catch (err) {
      console.error('Firebase session exchange error:', err);
      res.status(500).json({ error: 'Could not establish verified session.' });
    }
  });

  app.post('/api/auth/signin', async (req, res) => {
    try {
      const { email, password } = req.body as { email?: unknown; password?: unknown };
      if (typeof email !== 'string' || typeof password !== 'string') {
        res.status(400).json({ error: 'Email and password are required.' });
        return;
      }

      const cleanEmail = email.trim().toLowerCase();
      if (!isValidEmail(cleanEmail) || password.length === 0) {
        res.status(400).json({ error: 'Enter a valid email and password.' });
        return;
      }

      const store = await readUsersStore();
      const user = store.users.find((u) => u.email === cleanEmail);
      if (!user || !verifySecret(password, user.passwordSalt, user.passwordHash)) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      const token = signSessionToken(user.id);
      setSessionCookie(res, token);

      res.json({
        user: sanitizePublicUser(user),
        token,
      });
    } catch (err) {
      console.error('Sign in error:', err);
      res.status(500).json({ error: 'Sign in failed.' });
    }
  });

  app.post('/api/auth/reset-password', async (req, res) => {
    try {
      const { email, recoveryCode, newPassword } = req.body as {
        email?: unknown;
        recoveryCode?: unknown;
        newPassword?: unknown;
      };

      if (
        typeof email !== 'string' ||
        typeof recoveryCode !== 'string' ||
        typeof newPassword !== 'string'
      ) {
        res.status(400).json({ error: 'Email, recovery code, and new password are required.' });
        return;
      }

      const cleanEmail = email.trim().toLowerCase();
      const cleanCode = recoveryCode.trim().toUpperCase();

      if (!isValidEmail(cleanEmail) || !cleanCode) {
        res.status(400).json({ error: 'Valid email and recovery code are required.' });
        return;
      }
      if (newPassword.length < 8 || newPassword.length > 128) {
        res.status(400).json({ error: 'New password must be at least 8 characters long.' });
        return;
      }

      const store = await readUsersStore();
      const idx = store.users.findIndex((u) => u.email === cleanEmail);
      if (
        idx === -1 ||
        !verifySecret(cleanCode, store.users[idx].recoverySalt, store.users[idx].recoveryHash)
      ) {
        res.status(401).json({ error: 'Email or recovery code is incorrect.' });
        return;
      }

      const newSalt = crypto.randomBytes(16).toString('hex');
      store.users[idx].passwordSalt = newSalt;
      store.users[idx].passwordHash = hashWithSalt(newPassword, newSalt);
      await writeUsersStore(store);

      const token = signSessionToken(store.users[idx].id);
      setSessionCookie(res, token);

      res.json({
        user: sanitizePublicUser(store.users[idx]),
        token,
      });
    } catch (err) {
      console.error('Password reset error:', err);
      res.status(500).json({ error: 'Unable to reset password.' });
    }
  });

  app.post('/api/auth/change-password', async (req, res) => {
    try {
      const auth = await authenticateRequest(req);
      if (!auth) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      if (auth.usedCookie && !passesCookieCsrfCheck(req)) {
        res.status(403).json({ error: 'Request origin rejected.' });
        return;
      }

      const { currentPassword, newPassword } = req.body as {
        currentPassword?: unknown;
        newPassword?: unknown;
      };
      if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
        res.status(400).json({ error: 'Current and new passwords are required.' });
        return;
      }
      if (newPassword.length < 8 || newPassword.length > 128) {
        res.status(400).json({ error: 'New password must be at least 8 characters.' });
        return;
      }

      const store = await readUsersStore();
      const idx = store.users.findIndex((u) => u.id === auth.user.id);
      if (idx === -1) {
        res.status(401).json({ error: 'Account not found.' });
        return;
      }
      if (!verifySecret(currentPassword, store.users[idx].passwordSalt, store.users[idx].passwordHash)) {
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }

      const newSalt = crypto.randomBytes(16).toString('hex');
      store.users[idx].passwordSalt = newSalt;
      store.users[idx].passwordHash = hashWithSalt(newPassword, newSalt);
      await writeUsersStore(store);

      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Failed to change password.' });
    }
  });

  app.post('/api/auth/signout', (_req, res) => {
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', async (req, res) => {
    const auth = await authenticateRequest(req);
    if (!auth) {
      res.json({ user: null });
      return;
    }
    res.json({ user: sanitizePublicUser(auth.user) });
  });

  app.patch('/api/account/profile', async (req, res) => {
    try {
      const auth = await authenticateRequest(req);
      if (!auth) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      if (auth.usedCookie && !passesCookieCsrfCheck(req)) {
        res.status(403).json({ error: 'Request origin rejected.' });
        return;
      }

      const { name } = req.body as { name?: unknown };
      if (typeof name !== 'string') {
        res.status(400).json({ error: 'Display name is required.' });
        return;
      }
      const cleanName = name.trim();
      if (cleanName.length < 2 || cleanName.length > 80) {
        res.status(400).json({ error: 'Display name must be between 2 and 80 characters.' });
        return;
      }

      const store = await readUsersStore();
      const idx = store.users.findIndex((u) => u.id === auth.user.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }
      store.users[idx].name = cleanName;
      await writeUsersStore(store);

      res.json({ user: sanitizePublicUser(store.users[idx]) });
    } catch {
      res.status(500).json({ error: 'Failed to update profile.' });
    }
  });

  // --- Account Cloud Sync Routes (Playlists, Favorites, History, Bookmarks, Streams, Preferences) ---
  app.get('/api/account/sync', async (req, res) => {
    const auth = await authenticateRequest(req);
    if (!auth) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    res.json({ syncData: auth.user.syncData || null });
  });

  app.put('/api/account/sync', async (req, res) => {
    try {
      const auth = await authenticateRequest(req);
      if (!auth) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      if (auth.usedCookie && !passesCookieCsrfCheck(req)) {
        res.status(403).json({ error: 'Request origin rejected.' });
        return;
      }

      const { playlists, favoriteIds, history, bookmarks, streamHistory, preferences } = req.body as {
        playlists?: unknown;
        favoriteIds?: unknown;
        history?: unknown;
        bookmarks?: unknown;
        streamHistory?: unknown;
        preferences?: unknown;
      };

      const store = await readUsersStore();
      const idx = store.users.findIndex((u) => u.id === auth.user.id);
      if (idx === -1) {
        res.status(401).json({ error: 'Account not found.' });
        return;
      }

      const syncedAt = Date.now();
      store.users[idx].syncData = {
        playlists: Array.isArray(playlists) ? playlists.slice(0, 200) : [],
        favoriteIds: Array.isArray(favoriteIds)
          ? favoriteIds.filter((x): x is string => typeof x === 'string').slice(0, 1000)
          : [],
        history: Array.isArray(history) ? history.slice(0, 200) : [],
        bookmarks: Array.isArray(bookmarks) ? bookmarks.slice(0, 500) : [],
        streamHistory: Array.isArray(streamHistory) ? streamHistory.slice(0, 100) : [],
        preferences:
          preferences && typeof preferences === 'object' && !Array.isArray(preferences)
            ? (preferences as Record<string, unknown>)
            : undefined,
        syncedAt,
      };
      await writeUsersStore(store);

      res.json({ syncedAt, user: sanitizePublicUser(store.users[idx]) });
    } catch {
      res.status(500).json({ error: 'Failed to sync account data.' });
    }
  });

  app.delete('/api/account', async (req, res) => {
    try {
      const auth = await authenticateRequest(req);
      if (!auth) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      if (auth.usedCookie && !passesCookieCsrfCheck(req)) {
        res.status(403).json({ error: 'Request origin rejected.' });
        return;
      }

      const { password, idToken } = req.body as { password?: unknown; idToken?: unknown };
      let verifiedByFirebase = false;
      if (typeof idToken === 'string' && idToken.length > 0) {
        const fbUser = await verifyFirebaseIdToken(idToken);
        if (fbUser && fbUser.email === auth.user.email) {
          verifiedByFirebase = true;
        }
      }

      if (!verifiedByFirebase && (typeof password !== 'string' || !password)) {
        res.status(400).json({ error: 'Password confirmation is required to delete your account.' });
        return;
      }

      const store = await readUsersStore();
      const idx = store.users.findIndex((u) => u.id === auth.user.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }

      if (
        !verifiedByFirebase &&
        !verifySecret(password as string, store.users[idx].passwordSalt, store.users[idx].passwordHash)
      ) {
        res.status(401).json({ error: 'Incorrect password.' });
        return;
      }

      store.users.splice(idx, 1);
      await writeUsersStore(store);
      clearSessionCookie(res);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Failed to delete account.' });
    }
  });

  // Optional AI Subtitle Translation using Gemini 4 Hydrogen
  app.post('/api/ai/subtitles/translate', async (req, res) => {
    try {
      const { cues, targetLanguage } = req.body as {
        cues?: Array<{ id: string; start: number; end: number; text: string }>;
        targetLanguage?: string;
      };

      if (!Array.isArray(cues) || cues.length === 0 || !targetLanguage) {
        res.status(400).json({ error: 'Subtitle cues and targetLanguage are required.' });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'AI translation service is not configured. Add GEMINI_API_KEY to enable optional AI subtitle translation.',
        });
        return;
      }

      const clippedCues = cues.slice(0, 120);
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: JSON.stringify({
          targetLanguage,
          cues: clippedCues.map((c) => ({ id: c.id, text: c.text })),
        }),
        config: {
          systemInstruction:
            'You are a precise subtitle translator. Translate each cue text naturally into the requested targetLanguage while keeping concise subtitle length and preserving line breaks. Return JSON matching the schema.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                text: { type: Type.STRING },
              },
              required: ['id', 'text'],
            },
          },
        },
      });

      const raw = (response.text ?? '[]').trim();
      const translated = JSON.parse(raw) as Array<{ id: string; text: string }>;
      const map = new Map(translated.map((t) => [t.id, t.text]));

      const merged = clippedCues.map((cue) => ({
        ...cue,
        text: map.get(cue.id) ?? cue.text,
      }));

      res.json({ cues: merged, targetLanguage });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Subtitle translation failed.';
      res.status(500).json({ error: message });
    }
  });

  // Optional AI Language Detection & Metadata Assistance
  app.post('/api/ai/subtitles/detect', async (req, res) => {
    try {
      const { sampleText, title } = req.body as { sampleText?: string; title?: string };
      if (!sampleText && !title) {
        res.status(400).json({ error: 'Sample subtitle text or video title is required.' });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'AI analysis service is not configured. Add GEMINI_API_KEY to enable optional AI subtitle analysis.',
        });
        return;
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Video title: ${title ?? 'Unknown'}\nSubtitle excerpt:\n${(sampleText ?? '').slice(0, 2000)}`,
        config: {
          systemInstruction:
            'Identify the primary language (ISO code and human-readable name) and provide a brief 1-sentence description of the clip content.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              languageCode: { type: Type.STRING },
              languageName: { type: Type.STRING },
              summary: { type: Type.STRING },
            },
            required: ['languageCode', 'languageName', 'summary'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Language detection failed.';
      res.status(500).json({ error: message });
    }
  });

  if (!isProd) {
    app.use((req, res, next) => {
      if (req.method === 'GET' && req.path === '/') {
        const queryIdx = req.originalUrl.indexOf('?');
        const query = queryIdx >= 0 ? req.originalUrl.slice(queryIdx) : '';
        res.redirect(302, `/VDPlayer/${query}`);
        return;
      }
      next();
    });
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : { server: httpServer },
        ws: hmrDisabled ? false : undefined,
      },
      appType: 'spa',
    });
    if (hmrDisabled) {
      app.get(['/VDPlayer/@vite/client', '/@vite/client'], async (_req, res, next) => {
        try {
          const transformed = await vite.transformRequest('/@vite/client');
          if (!transformed) {
            next();
            return;
          }
          const patched = transformed.code
            .replace(
              'await wsTransport.connect(handlers);',
              '/* WebSocket HMR disabled when DISABLE_HMR=true */'
            )
            .replace(
              'await wsTransport.disconnect();',
              '/* WebSocket HMR disabled when DISABLE_HMR=true */'
            )
            .replace(
              'wsTransport.send(data);',
              '/* WebSocket HMR disabled when DISABLE_HMR=true */'
            );
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.send(patched);
        } catch (err) {
          next(err);
        }
      });
    }
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use('/VDPlayer', express.static(distPath));
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`VD Player server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start VD Player server:', err);
  process.exit(1);
});
