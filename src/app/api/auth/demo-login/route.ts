import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  signSessionToken,
  buildSessionCookieOptions,
  getDashboardPathForRole,
} from "@/lib/auth";
import { demoLoginSchema } from "@/lib/validation/auth";
import { logAudit, getClientIp } from "@/lib/audit";

const DEMO_EMAIL_BY_ROLE = {
  ADMIN: "admin@digitlms.demo",
  INSTRUCTOR: "instructor@digitlms.demo",
  STUDENT: "student@digitlms.demo",
} as const;

export async function POST(request: Request) {
  if (process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN !== "true") {
    return NextResponse.json(
      { error: "Demo login is disabled in this environment." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json().catch(() => null);
    const parsed = demoLoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid demo role." }, { status: 400 });
    }

    const email = DEMO_EMAIL_BY_ROLE[parsed.data.role];
    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isActive: true,
        mustChangePassword: true,
      },
    });

    if (!user || !user.isActive) {
      return NextResponse.json(
        { error: "Demo account not found or inactive. Run database seed first." },
        { status: 404 }
      );
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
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
      action: "DEMO_LOGIN_SUCCESS",
      entityType: "USER",
      entityId: user.id,
      ipAddress: getClientIp(request),
    });

    const response = NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        mustChangePassword: user.mustChangePassword,
      },
      redirectTo: getDashboardPathForRole(user.role),
    });
    const cookieOpts = buildSessionCookieOptions();
    response.cookies.set(cookieOpts.name, token, {
      httpOnly: cookieOpts.httpOnly,
      secure: cookieOpts.secure,
      sameSite: cookieOpts.sameSite,
      path: cookieOpts.path,
      maxAge: cookieOpts.maxAge,
    });
    return response;
  } catch (err) {
    console.error("[auth/demo-login] Unexpected error:", err);
    return NextResponse.json(
      { error: "Unable to sign in with demo account right now." },
      { status: 500 }
    );
  }
}
