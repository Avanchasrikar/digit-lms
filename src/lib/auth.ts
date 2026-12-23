import bcrypt from "bcryptjs";
import {
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifySessionToken,
  getDashboardPathForRole,
  type SessionPayload,
} from "@/lib/session-token";

export {
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifySessionToken,
  getDashboardPathForRole,
  type SessionPayload,
};

export const MAX_FAILED_LOGIN_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MINUTES = 15;
export const BCRYPT_ROUNDS = 12;

export async function hashPassword(plainPassword: string): Promise<string> {
  return bcrypt.hash(plainPassword, BCRYPT_ROUNDS);
}

export async function verifyPassword(
  plainPassword: string,
  passwordHash: string
): Promise<boolean> {
  return bcrypt.compare(plainPassword, passwordHash);
}

export function buildSessionCookieOptions(maxAgeSeconds = 60 * 60 * 12) {
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

export function isAccountLocked(lockedUntil: Date | null, now = new Date()): boolean {
  return Boolean(lockedUntil && lockedUntil.getTime() > now.getTime());
}

export function computeThrottleUpdate(
  currentFailedAttempts: number,
  now = new Date()
): { failedLoginAttempts: number; lockedUntil: Date | null } {
  const nextAttempts = currentFailedAttempts + 1;
  if (nextAttempts >= MAX_FAILED_LOGIN_ATTEMPTS) {
    return {
      failedLoginAttempts: 0,
      lockedUntil: new Date(now.getTime() + LOCKOUT_DURATION_MINUTES * 60 * 1000),
    };
  }
  return {
    failedLoginAttempts: nextAttempts,
    lockedUntil: null,
  };
}
