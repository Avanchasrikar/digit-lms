import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiRole } from "@/lib/guards";

export async function GET() {
  const { user, error } = await requireApiRole(["INSTRUCTOR"]);
  if (error || !user) return error;

  const assignments = await prisma.courseInstructor.findMany({
    where: { instructorId: user.id },
    include: {
      course: {
        include: {
          topics: { orderBy: { orderIndex: "asc" } },
          _count: {
            select: { enrollments: true, materials: true, questions: true, assessments: true },
          },
        },
      },
    },
  });

  return NextResponse.json({ courses: assignments.map((a) => a.course) });
}
