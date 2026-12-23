import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiRole } from "@/lib/guards";

export async function GET() {
  const { user, error } = await requireApiRole(["STUDENT"]);
  if (error || !user) return error;

  const enrollments = await prisma.enrollment.findMany({
    where: { studentId: user.id },
    include: {
      course: {
        include: {
          instructors: {
            include: { instructor: { select: { name: true } } },
          },
          _count: {
            select: { materials: true, topics: true, assessments: true },
          },
        },
      },
    },
  });

  return NextResponse.json({
    courses: enrollments.map((e) => e.course),
  });
}
