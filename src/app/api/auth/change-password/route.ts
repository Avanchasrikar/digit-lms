import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/guards";
import {
  verifyPassword,
  hashPassword,
  signSessionToken,
  buildSessionCookieOptions,
  getDashboardPathForRole,
} from "@/lib/auth";
import { changePasswordSchema } from "@/lib/validation/auth";
import { logAudit, getClientIp } from "@/lib/audit";

export async function POST(request: Request) {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = changePasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid password input." },
      { status: 400 }
    );
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: sessionUser.id },
    select: { id: true, passwordHash: true, role: true, email: true, name: true },
  });
  if (!dbUser) {
    return NextResponse.json({ error: "Account not found." }, { status: 404 });
  }

  const validCurrent = await verifyPassword(
    parsed.data.currentPassword,
    dbUser.passwordHash
  );
  if (!validCurrent) {
    return NextResponse.json(
      { error: "Current password is incorrect." },
      { status: 400 }
    );
  }

  const newHash = await hashPassword(parsed.data.newPassword);
  await prisma.user.update({
    where: { id: dbUser.id },
    data: { passwordHash: newHash, mustChangePassword: false },
  });

  await logAudit({
    actorId: dbUser.id,
    action: "PASSWORD_CHANGED",
    entityType: "USER",
    entityId: dbUser.id,
    ipAddress: getClientIp(request),
  });

  const newToken = await signSessionToken({
    sub: dbUser.id,
    email: dbUser.email,
    name: dbUser.name,
    role: dbUser.role,
    mustChangePassword: false,
  });

  const response = NextResponse.json({
    ok: true,
    redirectTo: getDashboardPathForRole(dbUser.role),
  });
  const cookieOpts = buildSessionCookieOptions();
  response.cookies.set(cookieOpts.name, newToken, {
    httpOnly: cookieOpts.httpOnly,
    secure: cookieOpts.secure,
    sameSite: cookieOpts.sameSite,
    path: cookieOpts.path,
    maxAge: cookieOpts.maxAge,
  });
  return response;
}
