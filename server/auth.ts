import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import {
  createSessionRecord,
  deleteSessionByTokenHash,
  findUserBySessionTokenHash,
  rowToAuthUser,
} from './db.ts';
import type { AuthUser } from '../src/types/academic.ts';

export const SESSION_COOKIE_NAME = 'academate_sid';
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function loadOrCreateSessionSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 32) {
    return envSecret;
  }
  return crypto.randomBytes(32).toString('hex');
}

const SESSION_SIGNING_SECRET = loadOrCreateSessionSecret();

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function signTokenId(rawToken: string): string {
  return crypto.createHmac('sha256', SESSION_SIGNING_SECRET).update(rawToken).digest('hex');
}

export function hashSessionToken(signedToken: string): string {
  return crypto.createHash('sha256').update(signedToken).digest('hex');
}

export function issueSessionForUser(userId: string): string {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const sig = signTokenId(rawToken);
  const fullToken = `${rawToken}.${sig}`;
  createSessionRecord(userId, hashSessionToken(fullToken), SESSION_TTL_MS);
  return fullToken;
}

function verifySignedTokenFormat(token: string): boolean {
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return false;
  const rawToken = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  if (!rawToken || !providedSig) return false;
  const expectedSig = signTokenId(rawToken);
  try {
    const a = Buffer.from(providedSig, 'hex');
    const b = Buffer.from(expectedSig, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

export function extractSessionToken(req: Request): string | null {
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken && verifySignedTokenFormat(cookieToken)) {
    return cookieToken;
  }

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer && verifySignedTokenFormat(bearer)) {
      return bearer;
    }
  }
  return null;
}

export function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const maxAgeSeconds = Math.floor(SESSION_TTL_MS / 1000);
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSeconds}`,
    isHttps ? 'SameSite=None' : 'SameSite=Lax',
    ...(isHttps ? ['Secure', 'Partitioned'] : []),
  ];
  res.setHeader('Set-Cookie', attrs.join('; '));
}

export function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    isHttps ? 'SameSite=None' : 'SameSite=Lax',
    ...(isHttps ? ['Secure', 'Partitioned'] : []),
  ];
  res.setHeader('Set-Cookie', attrs.join('; '));
}

export function revokeSessionToken(token: string | null): void {
  if (!token) return;
  deleteSessionByTokenHash(hashSessionToken(token));
}

export interface AuthenticatedRequest extends Request {
  authUser?: AuthUser;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const token = extractSessionToken(req);
  if (!token) {
    return res.status(401).json({
      error: 'Sesi login diperlukan untuk mengakses sumber daya ini.',
      code: 'UNAUTHORIZED',
    });
  }
  const userRow = findUserBySessionTokenHash(hashSessionToken(token));
  if (!userRow) {
    return res.status(401).json({
      error: 'Sesi tidak valid atau sudah kedaluwarsa. Silakan masuk kembali.',
      code: 'SESSION_EXPIRED',
    });
  }
  req.authUser = rowToAuthUser(userRow);
  return next();
}
