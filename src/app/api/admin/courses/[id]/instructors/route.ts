import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiRole } from "@/lib/guards";
import { assignInstructorSchema } from "@/lib/validation/admin";
import { logAudit, getClientIp } from "@/lib/audit";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user: admin, error } = await requireApiRole(["ADMIN"]);
  if (error || !admin) return error;

  const { id: courseId } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = assignInstructorSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid instructor ID." }, { status: 400 });
  }

  const [course, instructor] = await Promise.all([
    prisma.course.findUnique({ where: { id: courseId }, select: { id: true, code: true } }),
    prisma.user.findUnique({
      where: { id: parsed.data.instructorId },
      select: { id: true, role: true, isActive: true, name: true },
    }),
  ]);
  if (!course) return NextResponse.json({ error: "Course not found." }, { status: 404 });
  if (!instructor || instructor.role !== "INSTRUCTOR" || !instructor.isActive) {
    return NextResponse.json(
      { error: "Select an active instructor account." },
      { status: 400 }
    );
  }

  await prisma.courseInstructor.upsert({
    where: {
      courseId_instructorId: { courseId, instructorId: instructor.id },
    },
    update: {},
    create: { courseId, instructorId: instructor.id },
  });

  await logAudit({
    actorId: admin.id,
    action: "INSTRUCTOR_ASSIGNED",
    entityType: "COURSE",
    entityId: courseId,
    metadata: { instructorId: instructor.id, courseCode: course.code },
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
  const instructorId = searchParams.get("instructorId");
  if (!instructorId) {
    return NextResponse.json({ error: "instructorId query param required." }, { status: 400 });
  }

  await prisma.courseInstructor.deleteMany({
    where: { courseId, instructorId },
  });

  await logAudit({
    actorId: admin.id,
    action: "INSTRUCTOR_REMOVED",
    entityType: "COURSE",
    entityId: courseId,
    metadata: { instructorId },
    ipAddress: getClientIp(request),
  });

  return NextResponse.json({ ok: true });
}
