import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiRole } from "@/lib/guards";
import { hashPassword } from "@/lib/auth";
import { generateTempPassword } from "@/lib/password-gen";
import { logAudit, getClientIp } from "@/lib/audit";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user: admin, error } = await requireApiRole(["ADMIN"]);
  if (error || !admin) return error;

  const { id } = await context.params;
  const target = await prisma.user.findUnique({
    where: { id },
    select: { id: true, email: true, role: true },
  });
  if (!target) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }
  if (target.id === admin.id) {
    return NextResponse.json(
      { error: "Use Change Password to update your own password." },
      { status: 400 }
    );
  }

  const tempPassword = generateTempPassword(12);
  const passwordHash = await hashPassword(tempPassword);

  await prisma.user.update({
    where: { id: target.id },
    data: {
      passwordHash,
      mustChangePassword: true,
      failedLoginAttempts: 0,
      lockedUntil: null,
    },
  });

  await logAudit({
    actorId: admin.id,
    action: "TEMP_PASSWORD_RESET",
    entityType: "USER",
    entityId: target.id,
    metadata: { email: target.email },
    ipAddress: getClientIp(request),
  });

  return NextResponse.json({
    ok: true,
    email: target.email,
    temporaryPassword: tempPassword,
  });
}
