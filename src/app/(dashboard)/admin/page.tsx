import { redirect } from "next/navigation";
import { Users, BookOpen, GraduationCap, ShieldCheck, Activity } from "lucide-react";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/guards";
import { Card, Badge } from "@/components/ui/Card";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const user = await getSessionUser();
  if (!user || user.role !== "ADMIN") redirect("/login");

  const [
    studentCount,
    instructorCount,
    courseCount,
    enrollmentCount,
    recentLogs,
    results,
  ] = await Promise.all([
    prisma.user.count({ where: { role: "STUDENT", isActive: true } }),
    prisma.user.count({ where: { role: "INSTRUCTOR", isActive: true } }),
    prisma.course.count({ where: { isActive: true } }),
    prisma.enrollment.count(),
    prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 6,
      include: { actor: { select: { name: true, role: true } } },
    }),
    prisma.attempt.aggregate({
      where: { status: { not: "IN_PROGRESS" } },
      _avg: { percentage: true },
      _count: true,
    }),
  ]);

  const stats = [
    { label: "Active Students", value: studentCount, icon: GraduationCap, accent: "text-[#0B6FA4] bg-sky-50" },
    { label: "Active Instructors", value: instructorCount, icon: Users, accent: "text-[#0F2740] bg-slate-100" },
    { label: "Active Courses", value: courseCount, icon: BookOpen, accent: "text-[#0B6FA4] bg-sky-50" },
    { label: "Total Enrolments", value: enrollmentCount, icon: ShieldCheck, accent: "text-amber-800 bg-amber-50" },
    { label: "Completed Tests", value: results._count, icon: Activity, accent: "text-[#0F2740] bg-slate-100" },
    { label: "Average Score %", value: Math.round(results._avg.percentage ?? 0), icon: Activity, accent: "text-[#0B6FA4] bg-sky-50" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#0F2740]">
            Admin Overview
          </h1>
          <p className="text-sm text-slate-600">
            Live platform metrics pulled directly from PostgreSQL.
          </p>
        </div>
        <Badge tone="orange">Phase 1 · Auth &amp; Roles Live</Badge>
      </div>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <Card key={s.label} interactive className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">
                  {s.label}
                </p>
                <p className="mt-1.5 font-heading text-3xl font-bold text-[#0F2740]">
                  {s.value}
                </p>
              </div>
              <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${s.accent}`}>
                <Icon className="h-5 w-5" />
              </div>
            </Card>
          );
        })}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-heading text-lg font-semibold text-[#0F2740]">
              Recent Activity Log
            </h2>
            <Activity className="h-4 w-4 text-slate-400" />
          </div>
          {recentLogs.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
              No audit events recorded yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs text-slate-500 uppercase">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Action</th>
                    <th className="py-2 pr-3 font-medium">Actor</th>
                    <th className="py-2 font-medium">When</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-2.5 pr-3 font-medium text-[#0F2740]">
                        {log.action.replaceAll("_", " ")}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-600">
                        {log.actor?.name ?? "System"}
                      </td>
                      <td className="py-2.5 text-xs text-slate-500 whitespace-nowrap">
                        {new Intl.DateTimeFormat("en-IN", {
                          timeZone: "Asia/Kolkata",
                          dateStyle: "medium",
                          timeStyle: "short",
                        }).format(log.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card>
          <h2 className="font-heading text-lg font-semibold text-[#0F2740]">
            Next Phases
          </h2>
          <ul className="mt-4 space-y-3 text-sm text-slate-600">
            <li className="rounded-lg bg-[#F5F8FB] p-3">
              <span className="font-semibold text-[#0F2740]">Phase 2:</span> User CRUD,
              CSV bulk import with row errors, temp password reset, courses &amp; materials
            </li>
            <li className="rounded-lg bg-[#F5F8FB] p-3">
              <span className="font-semibold text-[#0F2740]">Phase 3:</span> AI Question
              Studio (Gemini 3.8 Flash + Groq fallback) &amp; approval workflow
            </li>
            <li className="rounded-lg bg-[#F5F8FB] p-3">
              <span className="font-semibold text-[#0F2740]">Phase 4:</span> Timed MCQ
              exam engine, server expiry grading &amp; result release
            </li>
          </ul>
        </Card>
      </div>
    </div>
  );
}
