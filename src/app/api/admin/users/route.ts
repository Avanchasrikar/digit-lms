import { NextResponse } from "next/server";
import type { Prisma, Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireApiRole } from "@/lib/guards";
import { hashPassword } from "@/lib/auth";
import { generateTempPassword } from "@/lib/password-gen";
import { createUserSchema } from "@/lib/validation/admin";
import { logAudit, getClientIp } from "@/lib/audit";

export async function GET(request: Request) {
  const { error } = await requireApiRole(["ADMIN"]);
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim() || "";
  const roleParam = searchParams.get("role")?.toUpperCase();
  const statusParam = searchParams.get("status")?.toLowerCase();

  const where: Prisma.UserWhereInput = {};
  if (roleParam === "STUDENT" || roleParam === "INSTRUCTOR" || roleParam === "ADMIN") {
    where.role = roleParam as Role;
  }
  if (statusParam === "active") where.isActive = true;
  if (statusParam === "inactive") where.isActive = false;
  if (q) {
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
    ];
  }

  const users = await prisma.user.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 200,
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      mustChangePassword: true,
      lockedUntil: true,
      lastLoginAt: true,
      createdAt: true,
      _count: {
        select: { enrollments: true, taughtCourses: true },
      },
    },
  });

  return NextResponse.json({ users });
}

export async function POST(request: Request) {
  const { user: admin, error } = await requireApiRole(["ADMIN"]);
  if (error || !admin) return error;

  const body = await request.json().catch(() => null);
  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid user input." },
      { status: 400 }
    );
  }

  const existing = await prisma.user.findUnique({
    where: { email: parsed.data.email },
    select: { id: true },
  });
  if (existing) {
    return NextResponse.json(
      { error: "An account with this email already exists." },
      { status: 409 }
    );
  }

  const usedTempPassword = !parsed.data.password;
  const plainPassword = parsed.data.password ?? generateTempPassword(12);
  const passwordHash = await hashPassword(plainPassword);

  const created = await prisma.user.create({
    data: {
      name: parsed.data.name,
      email: parsed.data.email,
      role: parsed.data.role,
      passwordHash,
      isActive: true,
      mustChangePassword: usedTempPassword,
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      mustChangePassword: true,
      createdAt: true,
    },
  });

  await logAudit({
    actorId: admin.id,
    action: "USER_CREATED",
    entityType: "USER",
    entityId: created.id,
    metadata: { email: created.email, role: created.role },
    ipAddress: getClientIp(request),
  });

  return NextResponse.json(
    {
      user: created,
      // Displayed once to the admin when auto-generated; never stored in plain text
      temporaryPassword: usedTempPassword ? plainPassword : null,
    },
    { status: 201 }
  );
}
