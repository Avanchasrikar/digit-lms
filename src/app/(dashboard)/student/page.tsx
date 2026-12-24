import { redirect } from "next/navigation";
import { Flame, BookOpen, CalendarCheck, Target } from "lucide-react";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/guards";
import { Card, Badge } from "@/components/ui/Card";
import { StudentInsights } from "@/components/insights/StudentInsights";

export const dynamic = "force-dynamic";

export default async function StudentDashboardPage() {
  const user = await getSessionUser();
  if (!user || user.role !== "STUDENT") redirect("/login");

  const [enrollments, streak, upcomingAssessments, todayTasksCount] =
    await Promise.all([
      prisma.enrollment.findMany({
        where: { studentId: user.id },
        include: {
          course: {
            include: {
              topics: { orderBy: { orderIndex: "asc" } },
            },
          },
        },
      }),
      prisma.userStreak.findUnique({ where: { userId: user.id } }),
      prisma.assessment.findMany({
        where: {
          isPublished: true,
          closesAt: { gte: new Date() },
          course: { enrollments: { some: { studentId: user.id } } },
        },
        include: { course: { select: { code: true, title: true } } },
        orderBy: { opensAt: "asc" },
        take: 4,
      }),
      prisma.dailyTask.count({ where: { userId: user.id } }),
    ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#0F2740]">
            Hello, {user.name.split(" ")[0]}
          </h1>
          <p className="text-sm text-slate-600">
            Track your enrolled courses, upcoming tests, and mastery progress.
          </p>
        </div>
        <Badge tone="orange">Phase 1 · Live Student Portal</Badge>
      </div>

      {/* Top metric row */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card interactive className="flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">
              Current Streak (IST)
            </p>
            <p className="mt-1.5 font-heading text-3xl font-bold text-[#0F2740]">
              {streak?.currentStreak ?? 0}{" "}
              <span className="text-sm font-normal text-slate-500">days</span>
            </p>
          </div>
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-[#F7941D]">
            <Flame className="h-5 w-5" />
          </div>
        </Card>

        <Card interactive className="flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">
              Enrolled Courses
            </p>
            <p className="mt-1.5 font-heading text-3xl font-bold text-[#0F2740]">
              {enrollments.length}
            </p>
          </div>
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-50 text-[#0B6FA4]">
            <BookOpen className="h-5 w-5" />
          </div>
        </Card>

        <Card interactive className="flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">
              Upcoming Tests
            </p>
            <p className="mt-1.5 font-heading text-3xl font-bold text-[#0F2740]">
              {upcomingAssessments.length}
            </p>
          </div>
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-50 text-[#0B6FA4]">
            <CalendarCheck className="h-5 w-5" />
          </div>
        </Card>

        <Card interactive className="flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">
              Daily Tasks Logged
            </p>
            <p className="mt-1.5 font-heading text-3xl font-bold text-[#0F2740]">
              {todayTasksCount}
            </p>
          </div>
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <Target className="h-5 w-5" />
          </div>
        </Card>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <h2 className="font-heading text-lg font-semibold text-[#0F2740]">
            My Enrolled Courses &amp; Topics
          </h2>
          {enrollments.length === 0 ? (
            <p className="mt-4 rounded-lg border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
              You are not enrolled in any courses yet. Contact your administrator.
            </p>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              {enrollments.map(({ course }) => (
                <div
                  key={course.id}
                  className="rounded-xl border border-slate-200 bg-[#F5F8FB] p-4"
                >
                  <span className="rounded bg-[#0F2740] px-2 py-0.5 text-xs font-semibold text-white">
                    {course.code}
                  </span>
                  <h3 className="mt-2 font-heading text-base font-semibold text-[#0F2740]">
                    {course.title}
                  </h3>
                  <p className="mt-1 text-xs text-slate-600">
                    {course.topics.length} topic(s):{" "}
                    {course.topics.map((t) => t.name).join(", ") || "None yet"}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <h2 className="font-heading text-lg font-semibold text-[#0F2740]">
            Mastery Legend
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Populated from real graded attempts starting Phase 4–6.
          </p>
          <div className="mt-4 space-y-2.5">
            <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              <span>Below 50%</span>
              <span>Needs Practice</span>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
              <span>50% – 74%</span>
              <span>Developing</span>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
              <span>75% and above</span>
              <span>Mastered</span>
            </div>
          </div>

          <div className="mt-5 border-t border-slate-100 pt-4">
            <h3 className="text-sm font-semibold text-[#0F2740]">Upcoming Tests</h3>
            {upcomingAssessments.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                No published upcoming tests right now.
              </p>
            ) : (
              <ul className="mt-2 space-y-2 text-xs text-slate-600">
                {upcomingAssessments.map((a) => (
                  <li key={a.id} className="rounded-lg bg-[#F5F8FB] p-2.5">
                    <p className="font-semibold text-[#0F2740]">{a.title}</p>
                    <p>{a.course.code}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>
      <StudentInsights studentId={user.id} />
    </div>
  );
}
