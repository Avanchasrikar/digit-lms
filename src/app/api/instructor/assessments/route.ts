import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireApiRole, assertInstructorOwnsCourse } from "@/lib/guards";
import { finalizeAttempt, finalizeExpired } from "@/lib/exam";

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function GET() {
  const { user, error } = await requireApiRole(["INSTRUCTOR"]);
  if (error || !user) return error;
  const mine = { instructors: { some: { instructorId: user.id } } };
  const open = await prisma.assessment.findMany({ where: { course: mine }, select: { id: true } });
  for (const a of open) await finalizeExpired({ assessmentId: a.id });
  const courses = await prisma.course.findMany({
    where: mine,
    select: {
      id: true,
      title: true,
      questions: {
        where: { status: "APPROVED" },
        select: { id: true, prompt: true, difficulty: true, topic: { select: { name: true } } },
      },
      assessments: {
        orderBy: { createdAt: "desc" },
        include: {
          attempts: {
            select: { id: true, status: true, score: true, totalMarks: true, passed: true, student: { select: { name: true } } },
          },
        },
      },
    },
  });
  return NextResponse.json({ courses });
}

const createSchema = z.object({
  courseId: z.string().min(1),
  title: z.string().trim().min(3, "Title needs at least 3 characters.").max(150),
  durationMinutes: z.number().int().min(1).max(300),
  passingMarks: z.number().int().min(1),
  opensAt: z.coerce.date(),
  closesAt: z.coerce.date(),
  questionIds: z.array(z.string()).min(1, "Select at least one question.").max(100),
});

export async function POST(request: Request) {
  const { user, error } = await requireApiRole(["INSTRUCTOR"]);
  if (error || !user) return error;
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return bad(parsed.error.issues[0].message);
  const { questionIds, ...data } = parsed.data;
  if (!(await assertInstructorOwnsCourse(user.id, data.courseId))) return bad("Access denied.", 403);
  if (data.closesAt <= data.opensAt || data.closesAt <= new Date()) return bad("Check the opening and closing times.");
  if (data.passingMarks > questionIds.length) return bad("Passing marks cannot exceed total marks.");
  const questions = await prisma.question.findMany({
    where: { id: { in: questionIds }, courseId: data.courseId, status: "APPROVED" },
    select: { id: true, difficulty: true },
  });
  if (questions.length !== new Set(questionIds).size) return bad("Only approved questions of this course can be used.");
  const count = (d: string) => questions.filter((q) => q.difficulty === d).length;
  await prisma.assessment.create({
    data: {
      ...data,
      createdById: user.id,
      totalMarks: questions.length,
      easyCount: count("EASY"),
      mediumCount: count("MEDIUM"),
      hardCount: count("HARD"),
      questions: { create: questions.map((q, i) => ({ questionId: q.id, orderIndex: i })) },
    },
  });
  return NextResponse.json({ ok: true }, { status: 201 });
}

export async function PATCH(request: Request) {
  const { user, error } = await requireApiRole(["INSTRUCTOR"]);
  if (error || !user) return error;
  const parsed = z
    .object({ id: z.string(), action: z.enum(["publish", "release"]) })
    .safeParse(await request.json().catch(() => null));
  if (!parsed.success) return bad("Invalid request.");
  const { id, action } = parsed.data;
  const test = await prisma.assessment.findUnique({ where: { id }, include: { questions: { include: { question: true } } } });
  if (!test || !(await assertInstructorOwnsCourse(user.id, test.courseId))) return bad("Access denied.", 403);
  const now = new Date();
  if (action === "publish") {
    if (test.questions.some((q) => q.question.status !== "APPROVED")) return bad("All questions must be approved.");
    await prisma.assessment.update({ where: { id }, data: { isPublished: true, publishedAt: now } });
  } else {
    if (!test.isPublished) return bad("Publish the test first.");
    // Close the test before answers become visible
    await prisma.assessment.update({ where: { id }, data: { closesAt: test.closesAt < now ? test.closesAt : now } });
    const running = await prisma.attempt.findMany({ where: { assessmentId: id, status: "IN_PROGRESS" }, select: { id: true } });
    for (const a of running) await finalizeAttempt(a.id);
    await prisma.assessment.update({ where: { id }, data: { resultsReleasedAt: now } });
  }
  return NextResponse.json({ ok: true });
}
