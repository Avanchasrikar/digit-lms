import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireApiRole } from "@/lib/guards";
import { topicRows } from "@/lib/analytics";
import { istDate, nextStreak } from "@/lib/streak";

/** Only questions whose answers are already released, and not part of any unreleased test. */
const practiceWhere = (studentId: string): Prisma.QuestionWhereInput => ({
  status: "APPROVED",
  course: { enrollments: { some: { studentId } } },
  assessmentQuestions: {
    some: { assessment: { resultsReleasedAt: { not: null } } },
    none: { assessment: { resultsReleasedAt: null } },
  },
});

/** Serialises requests from one student, so tasks are not created or counted twice. */
const lock = (tx: Prisma.TransactionClient, id: string) =>
  tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${id}))`;

async function createToday(studentId: string, today: string) {
  const rows = await topicRows({ studentId, assessment: { resultsReleasedAt: { not: null } } });
  const rank = new Map(rows.map((r) => [r.topicId, r.pct]));
  const weakestFirst = <T extends { topicId: string | null }>(list: T[]) =>
    list.sort((a, b) => (rank.get(a.topicId ?? "") ?? 101) - (rank.get(b.topicId ?? "") ?? 101));

  const questions = weakestFirst(
    await prisma.question.findMany({ where: practiceWhere(studentId), include: { topic: true }, take: 100 })
  ).slice(0, 2);
  const materials = weakestFirst(
    await prisma.material.findMany({
      where: { course: { enrollments: { some: { studentId } } } },
      include: { topic: true },
      take: 100,
    })
  ).slice(0, 3 - questions.length);

  const tasks = [
    ...questions.map((q) => ({
      topicId: q.topicId,
      taskType: "PRACTICE",
      title: `Practise: ${q.topic.name}`,
      description: "Answer one revision question.",
      targetUrl: `practice:${q.id}`,
    })),
    ...materials.map((m) => ({
      topicId: m.topicId,
      taskType: "READ",
      title: `Study: ${m.title}`,
      description: m.topic ? `Revise ${m.topic.name}.` : "Read this course material.",
      targetUrl: `/student/courses/${m.courseId}`,
    })),
  ];
  await prisma.$transaction(async (tx) => {
    await lock(tx, studentId);
    if (await tx.dailyTask.count({ where: { userId: studentId, dateIst: today } })) return;
    await tx.dailyTask.createMany({ data: tasks.map((t) => ({ ...t, userId: studentId, dateIst: today })) });
  });
}

export async function GET() {
  const { user, error } = await requireApiRole(["STUDENT"]);
  if (error || !user) return error;
  const today = istDate();
  const where = { userId: user.id, dateIst: today };
  if (!(await prisma.dailyTask.count({ where }))) await createToday(user.id, today);

  const [tasks, streak, done] = await Promise.all([
    prisma.dailyTask.findMany({ where, orderBy: { createdAt: "asc" } }),
    prisma.userStreak.findUnique({ where: { userId: user.id } }),
    prisma.dailyTask.findMany({
      where: { userId: user.id, completed: true, dateIst: { gte: istDate(27) } },
      select: { dateIst: true },
    }),
  ]);
  const ids = tasks.filter((t) => t.targetUrl.startsWith("practice:")).map((t) => t.targetUrl.slice(9));
  const questions = await prisma.question.findMany({
    where: { id: { in: ids }, ...practiceWhere(user.id) },
    select: { id: true, prompt: true, options: true }, // no answers
  });
  const alive = streak?.lastActiveDateIst === today || streak?.lastActiveDateIst === istDate(1);
  const active = new Set(done.map((d) => d.dateIst));

  return NextResponse.json({
    current: alive ? streak!.currentStreak : 0,
    best: streak?.bestStreak ?? 0,
    days: Array.from({ length: 28 }, (_, i) => istDate(27 - i)).map((date) => ({ date, done: active.has(date) })),
    tasks: tasks.map((t) => ({
      ...t,
      question: questions.find((q) => t.targetUrl === `practice:${q.id}`) ?? null,
    })),
  });
}

export async function POST(request: Request) {
  const { user, error } = await requireApiRole(["STUDENT"]);
  if (error || !user) return error;
  const body = await request.json().catch(() => null);
  const today = istDate();
  const task = await prisma.dailyTask.findFirst({
    where: { id: String(body?.id), userId: user.id, dateIst: today },
  });
  if (!task) return NextResponse.json({ error: "Task not found. Refresh the page." }, { status: 404 });

  let feedback = "Task completed.";
  if (task.taskType === "PRACTICE") {
    const q = await prisma.question.findFirst({
      where: { id: task.targetUrl.slice(9), ...practiceWhere(user.id) },
    });
    if (!q) return NextResponse.json({ error: "This question is no longer available." }, { status: 409 });
    const options = q.options as { id: string; text: string }[];
    const chosen = options.find((o) => o.id === body?.answer);
    if (!chosen) return NextResponse.json({ error: "Choose an answer." }, { status: 400 });
    const right = options.find((o) => o.id === q.correctOptionId)?.text;
    feedback = `${chosen.id === q.correctOptionId ? "Correct!" : `Not quite. Correct answer: ${right}.`} ${q.explanation ?? ""}`;
  }

  await prisma.$transaction(async (tx) => {
    await lock(tx, user.id);
    const changed = await tx.dailyTask.updateMany({
      where: { id: task.id, completed: false },
      data: { completed: true, completedAt: new Date() },
    });
    if (!changed.count) return;
    const old = await tx.userStreak.findUnique({ where: { userId: user.id } });
    const current = nextStreak(old?.currentStreak ?? 0, old?.lastActiveDateIst ?? null, today, istDate(1));
    const data = { currentStreak: current, bestStreak: Math.max(current, old?.bestStreak ?? 0), lastActiveDateIst: today };
    await tx.userStreak.upsert({ where: { userId: user.id }, create: { userId: user.id, ...data }, update: data });
  });
  return NextResponse.json({ feedback });
}
