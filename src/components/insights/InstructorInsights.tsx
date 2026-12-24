import { prisma } from "@/lib/db";
import { instructorRows, level, type Filters } from "@/lib/analytics";
import { Card, Badge } from "@/components/ui/Card";

const field = "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";

export async function InstructorInsights({ instructorId, filters }: { instructorId: string; filters: Filters }) {
  const [rows, courses] = await Promise.all([
    instructorRows(instructorId, filters),
    prisma.course.findMany({ where: { instructors: { some: { instructorId } } }, select: { id: true, title: true } }),
  ]);
  const query = new URLSearchParams(filters as Record<string, string>).toString();

  return (
    <Card className="space-y-3">
      <h2 className="font-heading font-bold text-[#0F2740]">Student performance by topic</h2>
      <form className="flex flex-wrap gap-2">
        <input name="q" aria-label="Search" placeholder="Search student or topic" defaultValue={filters.q} className={field} />
        <select name="course" aria-label="Course" defaultValue={filters.course} className={field}>
          <option value="">All courses</option>
          {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
        </select>
        <select name="level" aria-label="Level" defaultValue={filters.level} className={field}>
          <option value="">All scores</option>
          <option value="weak">Below 50%</option>
        </select>
        <button className={field}>Apply</button>
        <a className={field} href={`/api/instructor/reports?${query}`}>Download CSV</a>
      </form>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr><th className="p-2">Student</th><th className="p-2">Course</th><th className="p-2">Topic</th><th className="p-2">Score</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.studentId + r.topicId} className="border-t">
                <td className="p-2">{r.student}</td>
                <td className="p-2">{r.course}</td>
                <td className="p-2">{r.topic}</td>
                <td className="p-2"><Badge tone={level(r.pct).tone}>{r.pct}% · {level(r.pct).label}</Badge></td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p className="p-2 text-sm">No completed results match.</p>}
      </div>
    </Card>
  );
}
