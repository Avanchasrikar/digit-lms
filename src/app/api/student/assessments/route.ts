import { NextResponse } from "next/server";
import { randomUUID, randomInt } from "crypto";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireApiRole } from "@/lib/guards";
import { finalizeAttempt, finalizeExpired } from "@/lib/exam";

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const shuffle = <T,>(list: T[]) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const enrolled = (studentId: string) => ({ course: { enrollments: { some: { studentId } } } });

export async function GET() {
  const { user, error } = await requireApiRole(["STUDENT"]);
  if (error || !user) return error;
  await finalizeExpired({ studentId: user.id });
  const tests = await prisma.assessment.findMany({
    where: { isPublished: true, ...enrolled(user.id) },
    orderBy: { opensAt: "desc" },
    include: {
      course: { select: { title: true } },
      questions: { orderBy: { orderIndex: "asc" }, include: { question: true } },
      attempts: { where: { studentId: user.id }, include: { answers: true } },
    },
  });
  // Scores and correct answers leave the server only after release
  return NextResponse.json({
    tests: tests.map((t) => {
      const attempt = t.attempts[0];
      const released = Boolean(t.resultsReleasedAt);
      return {
        id: t.id,
        title: t.title,
        course: t.course.title,
        minutes: t.durationMinutes,
        opensAt: t.opensAt,
        closesAt: t.closesAt,
        status: attempt?.status ?? null,
        result: released && attempt && attempt.status !== "IN_PROGRESS"
          ? {
              score: attempt.score,
              total: attempt.totalMarks,
              passed: attempt.passed,
              review: t.questions.map(({ question: q }) => {
                const options = q.options as { id: string; text: string }[];
                const text = (id?: string | null) => options.find((o) => o.id === id)?.text ?? "Not answered";
                return {
                  prompt: q.prompt,
                  yours: text(attempt.answers.find((a) => a.questionId === q.id)?.selectedOptionId),
                  correct: text(q.correctOptionId),
                  explanation: q.explanation,
                };
              }),
            }
          : null,
      };
    }),
  });
}

/** Start or resume */
export async function POST(request: Request) {
  const { user, error } = await requireApiRole(["STUDENT"]);
  if (error || !user) return error;
  const body = await request.json().catch(() => null);
  const test = await prisma.assessment.findFirst({
    where: { id: String(body?.id), isPublished: true, ...enrolled(user.id) },
    include: { questions: { include: { question: true } } },
  });
  if (!test) return bad("Test not found.", 404);
  const key = { assessmentId_studentId: { assessmentId: test.id, studentId: user.id } };
  let attempt = await prisma.attempt.findUnique({ where: key });
  const now = new Date();
  if (!attempt) {
    if (now < test.opensAt || now >= test.closesAt) return bad("This test is not open.");
    const order = shuffle(test.questions.map((q) => q.questionId));
    try {
      attempt = await prisma.attempt.create({
        data: {
          assessmentId: test.id,
          studentId: user.id,
          shuffleSeed: randomUUID(),
          questionOrder: order,
          optionOrders: Object.fromEntries(order.map((id) => [id, shuffle(["A", "B", "C", "D"])])),
          endsAt: new Date(Math.min(now.getTime() + test.durationMinutes * 60000, test.closesAt.getTime())),
        },
      });
    } catch {
      attempt = await prisma.attempt.findUniqueOrThrow({ where: key }); // double click
    }
  }
  if (attempt.status !== "IN_PROGRESS") return bad("You have already submitted this test.", 409);
  if (now >= attempt.endsAt) {
    await finalizeAttempt(attempt.id);
    return bad("Time is over. Your saved answers were submitted.", 409);
  }
  const answers = await prisma.attemptAnswer.findMany({ where: { attemptId: attempt.id } });
  const orders = attempt.optionOrders as Record<string, string[]>;
  return NextResponse.json({
    attemptId: attempt.id,
    title: test.title,
    remainingMs: attempt.endsAt.getTime() - now.getTime(),
    questions: (attempt.questionOrder as string[]).map((id) => {
      const q = test.questions.find((x) => x.questionId === id)!.question;
      const options = q.options as { id: string; text: string }[];
      const saved = answers.find((a) => a.questionId === id);
      return {
        id,
        prompt: q.prompt,
        options: orders[id].map((o) => options.find((x) => x.id === o)!),
        selected: saved?.selectedOptionId ?? null,
        marked: saved?.markedForReview ?? false,
      };
    }),
  });
}

const saveSchema = z.object({
  attemptId: z.string(),
  questionId: z.string(),
  selected: z.enum(["A", "B", "C", "D"]).nullable(),
  marked: z.boolean(),
});

export async function PUT(request: Request) {
  const { user, error } = await requireApiRole(["STUDENT"]);
  if (error || !user) return error;
  const parsed = saveSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return bad("Invalid answer.");
  const { attemptId, questionId, selected, marked } = parsed.data;
  const attempt = await prisma.attempt.findFirst({
    where: { id: attemptId, studentId: user.id, assessment: enrolled(user.id) },
    select: { questionOrder: true },
  });
  if (!attempt || !(attempt.questionOrder as string[]).includes(questionId)) return bad("Not allowed.", 403);
  const saved = await prisma.$transaction(async (tx) => {
    // Locks the attempt row, so grading and saving cannot overlap
    const live = await tx.attempt.updateMany({
      where: { id: attemptId, status: "IN_PROGRESS", endsAt: { gt: new Date() } },
      data: { updatedAt: new Date() },
    });
    if (!live.count) return false;
    const data = { selectedOptionId: selected, markedForReview: marked, savedAt: new Date() };
    await tx.attemptAnswer.upsert({
      where: { attemptId_questionId: { attemptId, questionId } },
      create: { attemptId, questionId, ...data },
      update: data,
    });
    return true;
  });
  return saved ? NextResponse.json({ ok: true }) : bad("Time is over or already submitted.", 409);
}

/** Submit */
export async function PATCH(request: Request) {
  const { user, error } = await requireApiRole(["STUDENT"]);
  if (error || !user) return error;
  const body = await request.json().catch(() => null);
  const attempt = await prisma.attempt.findFirst({
    where: { id: String(body?.attemptId), studentId: user.id },
    select: { id: true },
  });
  if (!attempt) return bad("Attempt not found.", 404);
  await finalizeAttempt(attempt.id);
  return NextResponse.json({ ok: true });
}
