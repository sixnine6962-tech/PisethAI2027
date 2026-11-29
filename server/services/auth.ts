import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import db from '../db.ts';

const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  return process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : EPHEMERAL_FALLBACK_SECRET;
}

export function generateNumericOtp(): string {
  return String(crypto.randomInt(100000, 999999));
}

export function hashOtp(channel: string, target: string, code: string): string {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(`${channel}:${target.toLowerCase()}:${code}`)
    .digest('hex');
}

export function verifyOtpHash(
  channel: string,
  target: string,
  code: string,
  expectedHash: string
): boolean {
  const actual = Buffer.from(hashOtp(channel, target, code), 'hex');
  const expected = Buffer.from(expectedHash, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  const actual = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

export interface AuthTokenPayload {
  sub: string;
  exp: number;
}

export function signAccessToken(userId: string): string {
  const payload: AuthTokenPayload = {
    sub: userId,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyAccessToken(token: string): AuthTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as AuthTokenPayload;
    if (!parsed.sub || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export interface SafeUser {
  id: string;
  fullName: string;
  age: number;
  email: string;
  emailProvider: string;
  emailVerified: boolean;
  preferredLanguage: string;
  accessTier: 'creator_20_plus' | 'learning_under_20';
  createdAt: string;
}

export interface AuthenticatedRequest extends Request {
  user?: SafeUser;
}

export function mapDbUserToSafeUser(row: {
  id: string;
  full_name: string;
  age: number;
  email: string;
  email_provider: string;
  email_verified: number;
  preferred_language: string;
  created_at: string;
}): SafeUser {
  return {
    id: row.id,
    fullName: row.full_name,
    age: row.age,
    email: row.email,
    emailProvider: row.email_provider,
    emailVerified: Boolean(row.email_verified),
    preferredLanguage: row.preferred_language,
    accessTier: row.age >= 20 ? 'creator_20_plus' : 'learning_under_20',
    createdAt: row.created_at,
  };
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in or create an account.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const payload = verifyAccessToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }

  const row = db
    .prepare(
      'SELECT id, full_name, age, email, email_provider, email_verified, preferred_language, created_at FROM users WHERE id = ?'
    )
    .get(payload.sub) as
    | {
        id: string;
        full_name: string;
        age: number;
        email: string;
        email_provider: string;
        email_verified: number;
        preferred_language: string;
        created_at: string;
      }
    | undefined;

  if (!row) {
    res.status(401).json({ error: 'Account not found.' });
    return;
  }

  req.user = mapDbUserToSafeUser(row);
  next();
}

export function requireAdult20Plus(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (req.user.age < 20) {
    res.status(403).json({
      error:
        'This capability (full 200+ creator tools) requires age 20 or older. Your account is in Learning & Research mode.',
      code: 'AGE_RESTRICTED_UNDER_20',
    });
    return;
  }
  next();
}
