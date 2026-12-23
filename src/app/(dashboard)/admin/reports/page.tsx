import { redirect } from "next/navigation";
import { Download, Users, BookOpen, GraduationCap, Activity } from "lucide-react";
import { getSessionUser } from "@/lib/guards";
import { Card } from "@/components/ui/Card";

export const dynamic = "force-dynamic";

const REPORTS = [
  {
    type: "users",
    title: "Users Report (CSV)",
    desc: "All students, instructors, and admins with active status, course counts, and last login time.",
    icon: Users,
  },
  {
    type: "courses",
    title: "Courses Summary (CSV)",
    desc: "Course codes, assigned instructors, enrolment counts, topics, materials, and assessments.",
    icon: BookOpen,
  },
  {
    type: "enrollments",
    title: "Student Enrolments (CSV)",
    desc: "Every course-to-student enrolment mapping with status and enrolment timestamp.",
    icon: GraduationCap,
  },
  {
    type: "activity",
    title: "Audit Activity Log (CSV)",
    desc: "Latest 1,000 security and administrative audit events (formula-injection protected).",
    icon: Activity,
  },
];

export default async function AdminReportsPage() {
  const user = await getSessionUser();
  if (!user || user.role !== "ADMIN") redirect("/login");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-[#0F2740]">CSV Reports</h1>
        <p className="text-sm text-slate-600">
          Export live PostgreSQL records safely. Spreadsheet formula characters are neutralized automatically.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {REPORTS.map((r) => {
          const Icon = r.icon;
          return (
            <Card key={r.type} interactive className="flex flex-col justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-[#0B6FA4]">
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-heading text-base font-semibold text-[#0F2740]">
                    {r.title}
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">{r.desc}</p>
                </div>
              </div>
              <a
                href={`/api/admin/reports?type=${r.type}`}
                className="inline-flex w-fit items-center gap-2 rounded-lg bg-[#0B6FA4] px-4 py-2 text-sm font-medium text-white hover:bg-[#095B87]"
              >
                <Download className="h-4 w-4" />
                Download CSV
              </a>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
