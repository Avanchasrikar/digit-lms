import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  verifyPassword,
  signSessionToken,
  buildSessionCookieOptions,
  isAccountLocked,
  computeThrottleUpdate,
  getDashboardPathForRole,
} from "@/lib/auth";
import { loginSchema } from "@/lib/validation/auth";
import { logAudit, getClientIp } from "@/lib/audit";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid login input." },
        { status: 400 }
      );
    }

    const { email, password } = parsed.data;
    const ip = getClientIp(request);

    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        passwordHash: true,
        isActive: true,
        mustChangePassword: true,
        failedLoginAttempts: true,
        lockedUntil: true,
      },
    });

    // Constant-message response prevents account enumeration
    if (!user) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    if (!user.isActive) {
      await logAudit({
        actorId: user.id,
        action: "LOGIN_BLOCKED_INACTIVE",
        entityType: "USER",
        entityId: user.id,
        ipAddress: ip,
      });
      return NextResponse.json(
        { error: "Your account has been deactivated. Contact an administrator." },
        { status: 403 }
      );
    }

    if (isAccountLocked(user.lockedUntil)) {
      const remainingMinutes = Math.max(
        1,
        Math.ceil(((user.lockedUntil?.getTime() ?? 0) - Date.now()) / 60000)
      );
      return NextResponse.json(
        {
          error: `Account temporarily locked due to repeated failed attempts. Try again in ${remainingMinutes} minute(s).`,
        },
        { status: 429 }
      );
    }

    const passwordMatches = await verifyPassword(password, user.passwordHash);
    if (!passwordMatches) {
      const throttle = computeThrottleUpdate(user.failedLoginAttempts);
      await prisma.user.update({
        where: { id: user.id },
        data: throttle,
      });
      await logAudit({
        actorId: user.id,
        action: throttle.lockedUntil ? "ACCOUNT_LOCKED" : "LOGIN_FAILED",
        entityType: "USER",
        entityId: user.id,
        ipAddress: ip,
      });
      return NextResponse.json(
        {
          error: throttle.lockedUntil
            ? "Too many failed attempts. Account locked for 15 minutes."
            : "Invalid email or password.",
        },
        { status: throttle.lockedUntil ? 429 : 401 }
      );
    }

    // Success: reset throttle counters and update lastLoginAt
    await prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
      },
    });

    const token = await signSessionToken({
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      mustChangePassword: user.mustChangePassword,
    });

    await logAudit({
      actorId: user.id,
      action: "LOGIN_SUCCESS",
      entityType: "USER",
      entityId: user.id,
      ipAddress: ip,
    });

    const redirectTo = user.mustChangePassword
      ? "/change-password"
      : getDashboardPathForRole(user.role);

    const response = NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        mustChangePassword: user.mustChangePassword,
      },
      redirectTo,
    });
    response.cookies.set(buildSessionCookieOptions().name, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 12,
    });
    return response;
  } catch (err) {
    console.error("[auth/login] Unexpected error:", err);
    return NextResponse.json(
      { error: "Unable to sign in right now. Please try again." },
      { status: 500 }
    );
  }
}
