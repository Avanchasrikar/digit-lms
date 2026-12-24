import { redirect } from "next/navigation";
import { BookOpen, Users, FileQuestion, ClipboardCheck } from "lucide-react";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/guards";
import { Card, Badge } from "@/components/ui/Card";
import { InstructorInsights } from "@/components/insights/InstructorInsights";

export const dynamic = "force-dynamic";

export default async function InstructorDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; course?: string; level?: string }>;
}) {
  const filters = await searchParams;
  const user = await getSessionUser();
  if (!user || user.role !== "INSTRUCTOR") redirect("/login");

  const assignments = await prisma.courseInstructor.findMany({
    where: { instructorId: user.id },
    include: {
      course: {
        include: {
          _count: {
            select: {
              enrollments: true,
              topics: true,
              questions: true,
              assessments: true,
            },
          },
        },
      },
    },
  });

  const courses = assignments.map((a) => a.course);
  const totalStudents = courses.reduce((acc, c) => acc + c._count.enrollments, 0);
  const totalQuestions = courses.reduce((acc, c) => acc + c._count.questions, 0);
  const totalAssessments = courses.reduce((acc, c) => acc + c._count.assessments, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#0F2740]">
            Welcome, {user.name.split(" ")[0]}
          </h1>
          <p className="text-sm text-slate-600">
            Instructor portal scoped strictly to your assigned courses.
          </p>
        </div>
        <Badge tone="blue">Phase 1 · Own-Course Access Ready</Badge>
      </div>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Assigned Courses", value: courses.length, icon: BookOpen },
          { label: "Enrolled Students", value: totalStudents, icon: Users },
          { label: "Question Bank", value: totalQuestions, icon: FileQuestion },
          { label: "Assessments", value: totalAssessments, icon: ClipboardCheck },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label} interactive className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">
                  {item.label}
                </p>
                <p className="mt-1.5 font-heading text-3xl font-bold text-[#0F2740]">
                  {item.value}
                </p>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-50 text-[#0B6FA4]">
                <Icon className="h-5 w-5" />
              </div>
            </Card>
          );
        })}
      </section>

      <Card>
        <h2 className="font-heading text-lg font-semibold text-[#0F2740]">
          Your Assigned Courses
        </h2>
        {courses.length === 0 ? (
          <p className="mt-4 rounded-lg border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
            No courses have been assigned to your account yet. An administrator can assign
            courses in Phase 2.
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            {courses.map((course) => (
              <div
                key={course.id}
                className="rounded-xl border border-slate-200 bg-[#F5F8FB] p-4 transition-colors hover:border-[#29ABE2]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded bg-[#0F2740] px-2 py-0.5 text-xs font-semibold text-white">
                    {course.code}
                  </span>
                  <span className="text-xs text-slate-500">
                    {course._count.topics} topic(s)
                  </span>
                </div>
                <h3 className="mt-2 font-heading text-base font-semibold text-[#0F2740]">
                  {course.title}
                </h3>
                <p className="mt-1 line-clamp-2 text-sm text-slate-600">
                  {course.description}
                </p>
                <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-500">
                  <span>{course._count.enrollments} students</span>
                  <span>{course._count.questions} questions</span>
                  <span>{course._count.assessments} tests</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
      <InstructorInsights instructorId={user.id} filters={filters} />
    </div>
  );
}
