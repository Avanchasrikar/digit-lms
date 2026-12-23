import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiRole } from "@/lib/guards";
import { updateUserSchema } from "@/lib/validation/admin";
import { logAudit, getClientIp } from "@/lib/audit";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user: admin, error } = await requireApiRole(["ADMIN"]);
  if (error || !admin) return error;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid update input." },
      { status: 400 }
    );
  }

  const target = await prisma.user.findUnique({
    where: { id },
    select: { id: true, role: true, email: true, isActive: true },
  });
  if (!target) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }
  if (target.id === admin.id && parsed.data.isActive === false) {
    return NextResponse.json(
      { error: "You cannot deactivate your own admin account." },
      { status: 400 }
    );
  }
  if (target.role === "ADMIN" && parsed.data.role) {
    return NextResponse.json(
      { error: "Admin accounts cannot be demoted from this screen." },
      { status: 400 }
    );
  }

  if (parsed.data.email && parsed.data.email !== target.email) {
    const conflict = await prisma.user.findUnique({
      where: { email: parsed.data.email },
      select: { id: true },
    });
    if (conflict) {
      return NextResponse.json(
        { error: "Another user already uses that email address." },
        { status: 409 }
      );
    }
  }

  const updated = await prisma.user.update({
    where: { id },
    data: {
      ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
      ...(parsed.data.email !== undefined ? { email: parsed.data.email } : {}),
      ...(parsed.data.role !== undefined ? { role: parsed.data.role } : {}),
      ...(parsed.data.isActive !== undefined
        ? {
            isActive: parsed.data.isActive,
            // Clear lockout when reactivating an account
            ...(parsed.data.isActive
              ? { failedLoginAttempts: 0, lockedUntil: null }
              : {}),
          }
        : {}),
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

  const action =
    parsed.data.isActive === false
      ? "USER_DEACTIVATED"
      : parsed.data.isActive === true && !target.isActive
        ? "USER_REACTIVATED"
        : "USER_UPDATED";

  await logAudit({
    actorId: admin.id,
    action,
    entityType: "USER",
    entityId: updated.id,
    metadata: { changed: Object.keys(parsed.data) },
    ipAddress: getClientIp(request),
  });

  return NextResponse.json({ user: updated });
}
