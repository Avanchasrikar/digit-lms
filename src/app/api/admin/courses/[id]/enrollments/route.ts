import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiRole } from "@/lib/guards";
import { enrollStudentSchema } from "@/lib/validation/admin";
import { logAudit, getClientIp } from "@/lib/audit";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user: admin, error } = await requireApiRole(["ADMIN"]);
  if (error || !admin) return error;

  const { id: courseId } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = enrollStudentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid student ID." }, { status: 400 });
  }

  const [course, student] = await Promise.all([
    prisma.course.findUnique({ where: { id: courseId }, select: { id: true, code: true } }),
    prisma.user.findUnique({
      where: { id: parsed.data.studentId },
      select: { id: true, role: true, isActive: true },
    }),
  ]);
  if (!course) return NextResponse.json({ error: "Course not found." }, { status: 404 });
  if (!student || student.role !== "STUDENT" || !student.isActive) {
    return NextResponse.json({ error: "Select an active student account." }, { status: 400 });
  }

  await prisma.enrollment.upsert({
    where: { courseId_studentId: { courseId, studentId: student.id } },
    update: {},
    create: { courseId, studentId: student.id },
  });

  await logAudit({
    actorId: admin.id,
    action: "STUDENT_ENROLLED",
    entityType: "COURSE",
    entityId: courseId,
    metadata: { studentId: student.id, courseCode: course.code },
    ipAddress: getClientIp(request),
  });

  return NextResponse.json({ ok: true }, { status: 201 });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user: admin, error } = await requireApiRole(["ADMIN"]);
  if (error || !admin) return error;

  const { id: courseId } = await context.params;
  const { searchParams } = new URL(request.url);
  const studentId = searchParams.get("studentId");
  if (!studentId) {
    return NextResponse.json({ error: "studentId query param required." }, { status: 400 });
  }

  await prisma.enrollment.deleteMany({
    where: { courseId, studentId },
  });

  await logAudit({
    actorId: admin.id,
    action: "STUDENT_UNENROLLED",
    entityType: "COURSE",
    entityId: courseId,
    metadata: { studentId },
    ipAddress: getClientIp(request),
  });

  return NextResponse.json({ ok: true });
}
