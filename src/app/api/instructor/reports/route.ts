import { instructorRows } from "@/lib/analytics";
import { buildCsv } from "@/lib/csv";
import { requireApiRole } from "@/lib/guards";

export async function GET(request: Request) {
  const { user, error } = await requireApiRole(["INSTRUCTOR"]);
  if (error || !user) return error;
  const rows = await instructorRows(user.id, Object.fromEntries(new URL(request.url).searchParams));
  const csv = buildCsv(
    ["Student", "Course", "Topic", "Correct", "Total", "Percent"],
    rows.map((r) => [r.student, r.course, r.topic, r.correct, r.total, r.pct])
  );
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="topic-performance.csv"',
    },
  });
}
