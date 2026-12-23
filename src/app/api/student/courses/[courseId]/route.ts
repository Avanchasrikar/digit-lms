import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiRole, assertStudentEnrolled } from "@/lib/guards";
import { getAuthorizedMaterialFileUrl } from "@/lib/storage";

export async function GET(
  _request: Request,
  context: { params: Promise<{ courseId: string }> }
) {
  const { user, error } = await requireApiRole(["STUDENT"]);
  if (error || !user) return error;

  const { courseId } = await context.params;
  if (!(await assertStudentEnrolled(user.id, courseId))) {
    return NextResponse.json(
      { error: "You are not enrolled in this course." },
      { status: 403 }
    );
  }

  const course = await prisma.course.findUnique({
    where: { id: courseId },
    include: {
      instructors: {
        include: { instructor: { select: { name: true } } },
      },
      topics: { orderBy: { orderIndex: "asc" } },
      materials: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          title: true,
          type: true,
          description: true,
          url: true,
          textContent: true,
          fileSizeBytes: true,
          createdAt: true,
          topic: { select: { id: true, name: true } },
        },
      },
    },
  });

  if (!course) {
    return NextResponse.json({ error: "Course not found." }, { status: 404 });
  }

  return NextResponse.json({
    course: {
      ...course,
      materials: course.materials.map((m) => ({
        ...m,
        // Never leak raw private Blob URLs to students; route through auth-checked endpoint
        url: m.type === "PDF" ? getAuthorizedMaterialFileUrl(m.id) : m.url,
      })),
    },
  });
}
