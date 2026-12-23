import test from "node:test";
import assert from "node:assert/strict";
import {
  hashPassword,
  verifyPassword,
  signSessionToken,
  verifySessionToken,
  isAccountLocked,
  computeThrottleUpdate,
  MAX_FAILED_LOGIN_ATTEMPTS,
  getDashboardPathForRole,
} from "../../src/lib/auth";
import { loginSchema, changePasswordSchema } from "../../src/lib/validation/auth";
import { getMasteryBand } from "../../src/lib/utils";

test("bcrypt password hashing and verification", async () => {
  const hash = await hashPassword("SecurePass123!");
  assert.notEqual(hash, "SecurePass123!");
  assert.equal(await verifyPassword("SecurePass123!", hash), true);
  assert.equal(await verifyPassword("WrongPass!", hash), false);
});

test("JWT sign and verify round-trip preserves role and claims", async () => {
  const token = await signSessionToken(
    {
      sub: "user_123",
      email: "student@digitlms.demo",
      name: "Rohan Deshmukh",
      role: "STUDENT",
      mustChangePassword: false,
    },
    "1h"
  );
  const decoded = await verifySessionToken(token);
  assert.ok(decoded);
  assert.equal(decoded.sub, "user_123");
  assert.equal(decoded.role, "STUDENT");
  assert.equal(decoded.mustChangePassword, false);
});

test("expired or tampered JWT is rejected", async () => {
  const expired = await signSessionToken(
    {
      sub: "user_123",
      email: "a@b.com",
      name: "A",
      role: "ADMIN",
      mustChangePassword: false,
    },
    "0s"
  );
  await new Promise((r) => setTimeout(r, 1100));
  assert.equal(await verifySessionToken(expired), null);
  assert.equal(await verifySessionToken("not.a.jwt"), null);
});

test("login throttling locks account after MAX_FAILED_LOGIN_ATTEMPTS", () => {
  const now = new Date("2026-12-23T10:00:00Z");
  const fourth = computeThrottleUpdate(MAX_FAILED_LOGIN_ATTEMPTS - 2, now);
  assert.equal(fourth.failedLoginAttempts, MAX_FAILED_LOGIN_ATTEMPTS - 1);
  assert.equal(fourth.lockedUntil, null);

  const fifth = computeThrottleUpdate(MAX_FAILED_LOGIN_ATTEMPTS - 1, now);
  assert.equal(fifth.failedLoginAttempts, 0);
  assert.ok(fifth.lockedUntil);
  assert.equal(isAccountLocked(fifth.lockedUntil, now), true);
  assert.equal(
    isAccountLocked(fifth.lockedUntil, new Date(now.getTime() + 16 * 60 * 1000)),
    false
  );
});

test("validation schemas enforce email and strong password rules", () => {
  assert.equal(
    loginSchema.safeParse({ email: "BAD-EMAIL", password: "x" }).success,
    false
  );
  assert.equal(
    loginSchema.safeParse({ email: "USER@Example.com", password: "pw" }).data?.email,
    "user@example.com"
  );
  assert.equal(
    changePasswordSchema.safeParse({
      currentPassword: "OldPassword1",
      newPassword: "short",
      confirmPassword: "short",
    }).success,
    false
  );
  assert.equal(
    changePasswordSchema.safeParse({
      currentPassword: "OldPassword1",
      newPassword: "NewStrongPassword9",
      confirmPassword: "NewStrongPassword9",
    }).success,
    true
  );
});

test("mastery bands and role redirects match spec", () => {
  assert.equal(getMasteryBand(49).label, "Needs Practice");
  assert.equal(getMasteryBand(50).label, "Developing");
  assert.equal(getMasteryBand(74).label, "Developing");
  assert.equal(getMasteryBand(75).label, "Mastered");
  assert.equal(getDashboardPathForRole("ADMIN"), "/admin");
  assert.equal(getDashboardPathForRole("INSTRUCTOR"), "/instructor");
  assert.equal(getDashboardPathForRole("STUDENT"), "/student");
});
