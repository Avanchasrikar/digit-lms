import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireApiRole } from "@/lib/guards";
import { createCourseSchema } from "@/lib/validation/admin";
import { logAudit, getClientIp } from "@/lib/audit";

export async function GET(request: Request) {
  const { error } = await requireApiRole(["ADMIN"]);
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim() || "";
  const status = searchParams.get("status")?.toLowerCase();

  const where: Prisma.CourseWhereInput = {};
  if (status === "active") where.isActive = true;
  if (status === "inactive") where.isActive = false;
  if (q) {
    where.OR = [
      { code: { contains: q, mode: "insensitive" } },
      { title: { contains: q, mode: "insensitive" } },
    ];
  }

  const courses = await prisma.course.findMany({
    where,
    orderBy: { createdAt: "desc" },
    include: {
      instructors: {
        include: {
          instructor: { select: { id: true, name: true, email: true } },
        },
      },
      _count: {
        select: { enrollments: true, topics: true, materials: true, assessments: true },
      },
    },
  });

  return NextResponse.json({ courses });
}

export async function POST(request: Request) {
  const { user: admin, error } = await requireApiRole(["ADMIN"]);
  if (error || !admin) return error;

  const body = await request.json().catch(() => null);
  const parsed = createCourseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid course input." },
      { status: 400 }
    );
  }

  const existing = await prisma.course.findUnique({
    where: { code: parsed.data.code },
    select: { id: true },
  });
  if (existing) {
    return NextResponse.json(
      { error: `Course code ${parsed.data.code} already exists.` },
      { status: 409 }
    );
  }

  const course = await prisma.course.create({
    data: {
      code: parsed.data.code,
      title: parsed.data.title,
      description: parsed.data.description,
    },
  });

  await logAudit({
    actorId: admin.id,
    action: "COURSE_CREATED",
    entityType: "COURSE",
    entityId: course.id,
    metadata: { code: course.code, title: course.title },
    ipAddress: getClientIp(request),
  });

  return NextResponse.json({ course }, { status: 201 });
}
