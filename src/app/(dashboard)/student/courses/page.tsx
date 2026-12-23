import Link from "next/link";
import { redirect } from "next/navigation";
import { BookOpen, ArrowRight } from "lucide-react";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/guards";
import { Card, Badge } from "@/components/ui/Card";

export const dynamic = "force-dynamic";

export default async function StudentCoursesPage() {
  const user = await getSessionUser();
  if (!user || user.role !== "STUDENT") redirect("/login");

  const enrollments = await prisma.enrollment.findMany({
    where: { studentId: user.id },
    include: {
      course: {
        include: {
          instructors: { include: { instructor: { select: { name: true } } } },
          _count: { select: { materials: true, topics: true, assessments: true } },
        },
      },
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-[#0F2740]">My Courses</h1>
        <p className="text-sm text-slate-600">
          Access study notes, PDFs, and video lectures for courses you are enrolled in.
        </p>
      </div>

      {enrollments.length === 0 ? (
        <Card className="py-10 text-center text-sm text-slate-500">
          You are not enrolled in any courses yet. Contact your administrator.
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {enrollments.map(({ course }) => (
            <Card key={course.id} interactive className="flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded bg-[#0F2740] px-2 py-0.5 text-xs font-semibold text-white">
                    {course.code}
                  </span>
                  <Badge tone="blue">{course._count.materials} material(s)</Badge>
                </div>
                <h2 className="mt-2.5 font-heading text-lg font-semibold text-[#0F2740]">
                  {course.title}
                </h2>
                <p className="mt-1 line-clamp-2 text-sm text-slate-600">
                  {course.description}
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  Instructor:{" "}
                  {course.instructors.map((i) => i.instructor.name).join(", ") || "TBA"}
                </p>
              </div>
              <Link
                href={`/student/courses/${course.id}`}
                className="inline-flex w-fit items-center gap-2 rounded-lg bg-[#0B6FA4] px-4 py-2 text-sm font-medium text-white hover:bg-[#095B87]"
              >
                <BookOpen className="h-4 w-4" />
                Open Materials
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
