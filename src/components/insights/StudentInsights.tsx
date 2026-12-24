import Link from "next/link";
import { prisma } from "@/lib/db";
import { topicRows, level } from "@/lib/analytics";
import { Card, Badge } from "@/components/ui/Card";

export async function StudentInsights({ studentId }: { studentId: string }) {
  // Only released results, and only enrolled courses
  const rows = await topicRows({
    studentId,
    assessment: { resultsReleasedAt: { not: null }, course: { enrollments: { some: { studentId } } } },
  });
  const weak = rows.filter((r) => r.pct < 50);
  const materials = await prisma.material.findMany({
    where: { topicId: { in: weak.map((r) => r.topicId) } },
    select: { id: true, title: true, topicId: true },
  });

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="space-y-3">
        <h2 className="font-heading font-bold text-[#0F2740]">Topic performance</h2>
        {!rows.length && <p className="text-sm">No released results yet.</p>}
        {rows.map((r) => (
          <div key={r.topicId} className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span>{r.topic} · {r.course}</span>
            <Badge tone={level(r.pct).tone}>{r.pct}% · {level(r.pct).label}</Badge>
          </div>
        ))}
      </Card>
      <Card className="space-y-3">
        <h2 className="font-heading font-bold text-[#0F2740]">Recommended for you</h2>
        {!weak.length && <p className="text-sm">No topics below 50%.</p>}
        {weak.map((r) => (
          <div key={r.topicId} className="text-sm">
            <p className="font-medium">Revise {r.topic} ({r.correct}/{r.total} correct)</p>
            <ul className="list-disc pl-5">
              {materials.filter((m) => m.topicId === r.topicId).map((m) => <li key={m.id}>{m.title}</li>)}
            </ul>
            <Link className="text-[#0B6FA4] underline" href={`/student/courses/${r.courseId}`}>Open course materials</Link>
          </div>
        ))}
      </Card>
    </div>
  );
}
