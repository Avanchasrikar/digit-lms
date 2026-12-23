import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiRole } from "@/lib/guards";
import { updateCourseSchema } from "@/lib/validation/admin";
import { logAudit, getClientIp } from "@/lib/audit";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireApiRole(["ADMIN"]);
  if (error) return error;

  const { id } = await context.params;
  const course = await prisma.course.findUnique({
    where: { id },
    include: {
      topics: { orderBy: { orderIndex: "asc" } },
      instructors: {
        include: {
          instructor: { select: { id: true, name: true, email: true, isActive: true } },
        },
      },
      enrollments: {
        orderBy: { enrolledAt: "desc" },
        include: {
          student: { select: { id: true, name: true, email: true, isActive: true } },
        },
      },
      _count: { select: { materials: true, questions: true, assessments: true } },
    },
  });

  if (!course) {
    return NextResponse.json({ error: "Course not found." }, { status: 404 });
  }
  return NextResponse.json({ course });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user: admin, error } = await requireApiRole(["ADMIN"]);
  if (error || !admin) return error;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateCourseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid course update." },
      { status: 400 }
    );
  }

  const existing = await prisma.course.findUnique({ where: { id }, select: { id: true, code: true } });
  if (!existing) {
    return NextResponse.json({ error: "Course not found." }, { status: 404 });
  }

  if (parsed.data.code && parsed.data.code !== existing.code) {
    const conflict = await prisma.course.findUnique({
      where: { code: parsed.data.code },
      select: { id: true },
    });
    if (conflict) {
      return NextResponse.json(
        { error: "Another course already uses that code." },
        { status: 409 }
      );
    }
  }

  const updated = await prisma.course.update({
    where: { id },
    data: parsed.data,
  });

  await logAudit({
    actorId: admin.id,
    action: "COURSE_UPDATED",
    entityType: "COURSE",
    entityId: updated.id,
    metadata: { changed: Object.keys(parsed.data) },
    ipAddress: getClientIp(request),
  });

  return NextResponse.json({ course: updated });
}
