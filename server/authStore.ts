import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';

export type UserRole = 'admin' | 'guru';

export interface StoredUser {
  id: string;
  username: string;
  nama: string;
  role: UserRole;
  kelasAjar: string; // '*' atau contoh: 'XII IPA 1'
  mapelAjar: string; // '*' atau contoh: 'MTK,IPA'
  aktif: boolean;
  passwordSalt: string;
  passwordHash: string;
  createdAt: string;
}

export interface PublicUser {
  id: string;
  username: string;
  nama: string;
  role: UserRole;
  kelasAjar: string;
  mapelAjar: string;
  aktif: boolean;
  createdAt: string;
  source: 'env' | 'store';
}

interface SessionRecord {
  userId: string;
  username: string;
  role: UserRole;
  expiresAt: number;
}

export interface AuthedRequest extends Request {
  authUser?: PublicUser;
  authToken?: string;
}

const SESSION_TTL_MS = 1000 * 60 * 60 * 8; // 8 jam
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

// In-memory store (hashed passwords only, no plaintext files)
const users = new Map<string, StoredUser>();
const activeSessions = new Map<string, SessionRecord>();
const failedAttempts = new Map<string, { count: number; lockedUntil: number }>();

const MAX_FAILED_ATTEMPTS = 6;
const LOCKOUT_MS = 60 * 1000 * 2; // 2 menit

function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
}

function hashPassword(password: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function getEnvAdmin(): { username: string; password: string } | null {
  const envPass = process.env.ADMIN_PASSWORD?.trim();
  if (!envPass) return null;
  const envUser = normalizeUsername(process.env.ADMIN_USERNAME?.trim() || 'admin');
  return {
    username: envUser || 'admin',
    password: envPass,
  };
}

function toPublicUser(u: StoredUser, source: 'env' | 'store' = 'store'): PublicUser {
  return {
    id: u.id,
    username: u.username,
    nama: u.nama,
    role: u.role,
    kelasAjar: u.kelasAjar,
    mapelAjar: u.mapelAjar,
    aktif: u.aktif,
    createdAt: u.createdAt,
    source,
  };
}

export function isAuthInitialized(): {
  initialized: boolean;
  envAdminConfigured: boolean;
  totalUsers: number;
  defaultUsername: string;
} {
  const envAdmin = getEnvAdmin();
  const hasStoredAdmin = Array.from(users.values()).some((u) => u.role === 'admin' && u.aktif);
  return {
    initialized: Boolean(envAdmin) || hasStoredAdmin,
    envAdminConfigured: Boolean(envAdmin),
    totalUsers: users.size + (envAdmin ? 1 : 0),
    defaultUsername: 'admin',
  };
}

function createSignedToken(jti: string): string {
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(jti)
    .digest('hex');
  return `${jti}.${sig}`;
}

function verifySignedToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [jti, sig] = parts;
  if (!jti || !sig) return null;
  const expected = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(jti)
    .digest('hex');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  return jti;
}

function issueSession(user: PublicUser): string {
  const jti = crypto.randomBytes(24).toString('hex');
  activeSessions.set(jti, {
    userId: user.id,
    username: user.username,
    role: user.role,
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
  return createSignedToken(jti);
}

function lookupUserById(userId: string): PublicUser | null {
  if (userId === 'env-admin') {
    const envAdmin = getEnvAdmin();
    if (!envAdmin) return null;
    return {
      id: 'env-admin',
      username: envAdmin.username,
      nama: 'Administrator Sekolah',
      role: 'admin',
      kelasAjar: '*',
      mapelAjar: '*',
      aktif: true,
      createdAt: new Date(0).toISOString(),
      source: 'env',
    };
  }
  const found = users.get(userId);
  if (!found || !found.aktif) return null;
  return toPublicUser(found, 'store');
}

export function getAuthFromToken(rawHeader: string | undefined): { user: PublicUser; jti: string } | null {
  if (!rawHeader || !rawHeader.startsWith('Bearer ')) return null;
  const token = rawHeader.slice('Bearer '.length).trim();
  const jti = verifySignedToken(token);
  if (!jti) return null;
  const rec = activeSessions.get(jti);
  if (!rec) return null;
  if (Date.now() > rec.expiresAt) {
    activeSessions.delete(jti);
    return null;
  }
  const user = lookupUserById(rec.userId);
  if (!user) {
    activeSessions.delete(jti);
    return null;
  }
  return { user, jti };
}

export function revokeSession(rawHeader: string | undefined): void {
  const parsed = getAuthFromToken(rawHeader);
  if (parsed) {
    activeSessions.delete(parsed.jti);
  }
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const parsed = getAuthFromToken(req.headers.authorization);
  if (!parsed) {
    res.status(401).json({
      ok: false,
      error: 'Sesi tidak valid atau sudah berakhir. Silakan masuk kembali.',
    });
    return;
  }
  req.authUser = parsed.user;
  req.authToken = parsed.jti;
  next();
}

export function requireRole(role: UserRole) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ ok: false, error: 'Silakan masuk terlebih dahulu.' });
      return;
    }
    if (req.authUser.role !== role) {
      res.status(403).json({
        ok: false,
        error: 'Akses ditolak. Fitur ini hanya tersedia untuk Administrator.',
      });
      return;
    }
    next();
  };
}

export function setupFirstAdmin(input: {
  username: string;
  nama: string;
  password: string;
}): { user: PublicUser; token: string } {
  const status = isAuthInitialized();
  if (status.envAdminConfigured) {
    throw new Error('Akun Administrator sudah dikonfigurasi melalui rahasia server (ADMIN_PASSWORD).');
  }
  if (status.initialized) {
    throw new Error('Akun Administrator awal sudah dibuat. Silakan gunakan halaman Masuk.');
  }

  const username = normalizeUsername(input.username);
  const nama = (input.nama || '').trim();
  const password = input.password || '';

  if (username.length < 3) {
    throw new Error('Username minimal 3 karakter (huruf, angka, titik, atau garis bawah).');
  }
  if (nama.length < 2) {
    throw new Error('Nama lengkap wajib diisi.');
  }
  if (password.length < 6) {
    throw new Error('Password minimal 6 karakter.');
  }

  const { salt, hash } = hashPassword(password);
  const id = crypto.randomUUID();
  const record: StoredUser = {
    id,
    username,
    nama,
    role: 'admin',
    kelasAjar: '*',
    mapelAjar: '*',
    aktif: true,
    passwordSalt: salt,
    passwordHash: hash,
    createdAt: new Date().toISOString(),
  };
  users.set(id, record);
  const publicUser = toPublicUser(record, 'store');
  const token = issueSession(publicUser);
  return { user: publicUser, token };
}

export function authenticateUser(
  rawUsername: string,
  password: string,
  rateKey: string
): { user: PublicUser; token: string } {
  const username = normalizeUsername(rawUsername || '');
  const now = Date.now();
  const attempt = failedAttempts.get(rateKey);
  if (attempt && attempt.lockedUntil > now) {
    const secs = Math.ceil((attempt.lockedUntil - now) / 1000);
    throw new Error(`Terlalu banyak percobaan gagal. Coba lagi dalam ${secs} detik.`);
  }

  const recordFailure = () => {
    const cur = failedAttempts.get(rateKey) ?? { count: 0, lockedUntil: 0 };
    const nextCount = cur.count + 1;
    if (nextCount >= MAX_FAILED_ATTEMPTS) {
      failedAttempts.set(rateKey, { count: 0, lockedUntil: now + LOCKOUT_MS });
    } else {
      failedAttempts.set(rateKey, { count: nextCount, lockedUntil: 0 });
    }
  };

  if (!username || !password) {
    recordFailure();
    throw new Error('Username dan password wajib diisi.');
  }

  // 1. Env admin always takes precedence when configured
  const envAdmin = getEnvAdmin();
  if (envAdmin && username === envAdmin.username) {
    const envBuf = Buffer.from(envAdmin.password, 'utf8');
    const inBuf = Buffer.from(password, 'utf8');
    const match =
      envBuf.length === inBuf.length && crypto.timingSafeEqual(envBuf, inBuf);
    if (!match) {
      recordFailure();
      throw new Error('Username atau password salah.');
    }
    failedAttempts.delete(rateKey);
    const pub = lookupUserById('env-admin')!;
    return { user: pub, token: issueSession(pub) };
  }

  // 2. Look up in hashed user store
  const stored = Array.from(users.values()).find((u) => u.username === username);
  if (!stored || !stored.aktif) {
    // Perform dummy hash work to reduce timing discrepancies
    hashPassword(password, '00000000000000000000000000000000');
    recordFailure();
    throw new Error('Username atau password salah.');
  }

  if (!verifyPassword(password, stored.passwordSalt, stored.passwordHash)) {
    recordFailure();
    throw new Error('Username atau password salah.');
  }

  failedAttempts.delete(rateKey);
  const pub = toPublicUser(stored, 'store');
  return { user: pub, token: issueSession(pub) };
}

export function listPublicUsers(): PublicUser[] {
  const result: PublicUser[] = [];
  const envAdmin = lookupUserById('env-admin');
  if (envAdmin) result.push(envAdmin);
  for (const u of users.values()) {
    result.push(toPublicUser(u, 'store'));
  }
  return result;
}

export function createManagedUser(input: {
  username: string;
  nama: string;
  password: string;
  role: UserRole;
  kelasAjar?: string;
  mapelAjar?: string;
}): PublicUser {
  const username = normalizeUsername(input.username || '');
  const nama = (input.nama || '').trim();
  const password = input.password || '';
  const role: UserRole = input.role === 'admin' ? 'admin' : 'guru';

  if (username.length < 3) {
    throw new Error('Username minimal 3 karakter (huruf kecil, angka, titik, atau underscore).');
  }
  if (nama.length < 2) {
    throw new Error('Nama lengkap wajib diisi.');
  }
  if (password.length < 6) {
    throw new Error('Password minimal 6 karakter.');
  }

  const envAdmin = getEnvAdmin();
  if (envAdmin && envAdmin.username === username) {
    throw new Error(`Username "${username}" sudah digunakan.`);
  }
  if (Array.from(users.values()).some((u) => u.username === username)) {
    throw new Error(`Username "${username}" sudah terdaftar.`);
  }

  const { salt, hash } = hashPassword(password);
  const id = crypto.randomUUID();
  const record: StoredUser = {
    id,
    username,
    nama,
    role,
    kelasAjar: role === 'admin' ? '*' : (input.kelasAjar || '*').trim() || '*',
    mapelAjar: role === 'admin' ? '*' : (input.mapelAjar || '*').trim().toUpperCase() || '*',
    aktif: true,
    passwordSalt: salt,
    passwordHash: hash,
    createdAt: new Date().toISOString(),
  };
  users.set(id, record);
  return toPublicUser(record, 'store');
}

export function updateManagedUser(
  userId: string,
  patch: {
    nama?: string;
    role?: UserRole;
    kelasAjar?: string;
    mapelAjar?: string;
    aktif?: boolean;
    newPassword?: string;
  },
  actorId: string
): PublicUser {
  if (userId === 'env-admin') {
    throw new Error('Akun Administrator bawaan server hanya bisa diubah lewat rahasia lingkungan.');
  }
  const existing = users.get(userId);
  if (!existing) {
    throw new Error('Pengguna tidak ditemukan.');
  }
  if (patch.aktif === false && userId === actorId) {
    throw new Error('Anda tidak dapat menonaktifkan akun Anda sendiri.');
  }

  if (patch.nama !== undefined) {
    const trimmed = patch.nama.trim();
    if (trimmed.length < 2) throw new Error('Nama minimal 2 karakter.');
    existing.nama = trimmed;
  }
  if (patch.role !== undefined && (patch.role === 'admin' || patch.role === 'guru')) {
    if (userId === actorId && patch.role !== 'admin') {
      throw new Error('Anda tidak dapat menurunkan peran akun Anda sendiri.');
    }
    existing.role = patch.role;
  }
  if (patch.kelasAjar !== undefined) {
    existing.kelasAjar = existing.role === 'admin' ? '*' : patch.kelasAjar.trim() || '*';
  }
  if (patch.mapelAjar !== undefined) {
    existing.mapelAjar = existing.role === 'admin' ? '*' : patch.mapelAjar.trim().toUpperCase() || '*';
  }
  if (patch.aktif !== undefined) {
    existing.aktif = Boolean(patch.aktif);
    if (!existing.aktif) {
      for (const [jti, sess] of activeSessions.entries()) {
        if (sess.userId === userId) activeSessions.delete(jti);
      }
    }
  }
  if (patch.newPassword && patch.newPassword.length > 0) {
    if (patch.newPassword.length < 6) {
      throw new Error('Password baru minimal 6 karakter.');
    }
    const { salt, hash } = hashPassword(patch.newPassword);
    existing.passwordSalt = salt;
    existing.passwordHash = hash;
  }

  users.set(userId, existing);
  return toPublicUser(existing, 'store');
}

export function deleteManagedUser(userId: string, actorId: string): void {
  if (userId === 'env-admin') {
    throw new Error('Akun Administrator bawaan server tidak dapat dihapus.');
  }
  if (userId === actorId) {
    throw new Error('Anda tidak dapat menghapus akun yang sedang digunakan.');
  }
  const existing = users.get(userId);
  if (!existing) {
    throw new Error('Pengguna tidak ditemukan.');
  }
  users.delete(userId);
  for (const [jti, sess] of activeSessions.entries()) {
    if (sess.userId === userId) activeSessions.delete(jti);
  }
}

export function changeOwnPassword(
  userId: string,
  currentPassword: string,
  newPassword: string
): void {
  if (userId === 'env-admin') {
    throw new Error(
      'Password Administrator bawaan server (ADMIN_PASSWORD) hanya dapat diubah melalui Settings → Secrets.'
    );
  }
  const existing = users.get(userId);
  if (!existing || !existing.aktif) {
    throw new Error('Akun pengguna tidak ditemukan.');
  }
  if (!currentPassword) {
    throw new Error('Password saat ini wajib diisi.');
  }
  if (!verifyPassword(currentPassword, existing.passwordSalt, existing.passwordHash)) {
    throw new Error('Password saat ini tidak sesuai.');
  }
  if (!newPassword || newPassword.length < 6) {
    throw new Error('Password baru minimal 6 karakter.');
  }
  if (currentPassword === newPassword) {
    throw new Error('Password baru harus berbeda dari password saat ini.');
  }
  const { salt, hash } = hashPassword(newPassword);
  existing.passwordSalt = salt;
  existing.passwordHash = hash;
  users.set(userId, existing);
}
