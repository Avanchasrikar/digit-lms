import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

export type TopicRow = {
  studentId: string; student: string; courseId: string; course: string;
  topicId: string; topic: string; correct: number; total: number; pct: number;
};

/** Topic-wise scores per student from completed attempts. Unanswered counts as wrong. */
export async function topicRows(where: Prisma.AttemptWhereInput): Promise<TopicRow[]> {
  const attempts = await prisma.attempt.findMany({
    where: { ...where, status: { not: "IN_PROGRESS" } },
    include: {
      student: { select: { name: true } },
      answers: true,
      assessment: {
        include: {
          course: { select: { title: true } },
          questions: { include: { question: { include: { topic: true } } } },
        },
      },
    },
  });
  const rows = new Map<string, TopicRow>();
  for (const a of attempts) {
    for (const { question: q } of a.assessment.questions) {
      const key = `${a.studentId}:${q.topicId}`;
      const row = rows.get(key) ?? {
        studentId: a.studentId, student: a.student.name, courseId: a.assessment.courseId,
        course: a.assessment.course.title, topicId: q.topicId, topic: q.topic.name,
        correct: 0, total: 0, pct: 0,
      };
      row.total += 1;
      if (a.answers.find((x) => x.questionId === q.id)?.selectedOptionId === q.correctOptionId) row.correct += 1;
      row.pct = Math.round((row.correct / row.total) * 100);
      rows.set(key, row);
    }
  }
  return [...rows.values()].sort((x, y) => x.pct - y.pct);
}

export type Filters = { q?: string; course?: string; level?: string };

export async function instructorRows(instructorId: string, f: Filters) {
  const rows = await topicRows({
    assessment: { course: { instructors: { some: { instructorId } } } },
  });
  const q = f.q?.trim().toLowerCase() ?? "";
  return rows.filter(
    (r) =>
      (!f.course || r.courseId === f.course) &&
      (f.level !== "weak" || r.pct < 50) &&
      (!q || `${r.student} ${r.topic}`.toLowerCase().includes(q))
  );
}

export const level = (pct: number) =>
  pct < 50
    ? { label: "Weak", tone: "red" as const }
    : pct < 75
      ? { label: "Improving", tone: "yellow" as const }
      : { label: "Strong", tone: "green" as const };
