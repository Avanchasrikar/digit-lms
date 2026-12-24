import { NextResponse } from "next/server";
import type { Prisma, Difficulty, QuestionSource, QuestionStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireApiRole, assertInstructorOwnsCourse } from "@/lib/guards";
import { getAiConfigStatus } from "@/lib/ai/service";
import { manualQuestionSchema } from "@/lib/validation/questions";
import { logAudit, getClientIp } from "@/lib/audit";

export async function GET(
  request: Request,
  context: { params: Promise<{ courseId: string }> }
) {
  const { user, error } = await requireApiRole(["INSTRUCTOR"]);
  if (error || !user) return error;

  const { courseId } = await context.params;
  if (!(await assertInstructorOwnsCourse(user.id, courseId))) {
    return NextResponse.json({ error: "Access denied to this course." }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const topicId = searchParams.get("topicId")?.trim() || "";
  const difficulty = searchParams.get("difficulty")?.toUpperCase();
  const status = searchParams.get("status")?.toUpperCase();
  const source = searchParams.get("source")?.toUpperCase();
  const q = searchParams.get("q")?.trim() || "";

  const where: Prisma.QuestionWhereInput = { courseId };
  if (topicId) where.topicId = topicId;
  if (difficulty === "EASY" || difficulty === "MEDIUM" || difficulty === "HARD") {
    where.difficulty = difficulty as Difficulty;
  }
  if (status === "DRAFT" || status === "APPROVED" || status === "REJECTED") {
    where.status = status as QuestionStatus;
  }
  if (source === "AI" || source === "MANUAL") {
    where.source = source as QuestionSource;
  }
  if (q) {
    where.prompt = { contains: q, mode: "insensitive" };
  }

  const [questions, topics, materials] = await Promise.all([
    prisma.question.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 200,
      include: {
        topic: { select: { id: true, name: true } },
        material: { select: { id: true, title: true, type: true } },
        reviewedBy: { select: { name: true } },
        _count: { select: { assessmentQuestions: true } },
      },
    }),
    prisma.topic.findMany({
      where: { courseId },
      orderBy: { orderIndex: "asc" },
      select: { id: true, name: true },
    }),
    prisma.material.findMany({
      where: { courseId, textContent: { not: null } },
      orderBy: { createdAt: "desc" },
      select: { id: true, title: true, type: true, topicId: true },
    }),
  ]);

  return NextResponse.json({
    questions,
    topics,
    materials,
    aiStatus: getAiConfigStatus(),
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ courseId: string }> }
) {
  const { user, error } = await requireApiRole(["INSTRUCTOR"]);
  if (error || !user) return error;

  const { courseId } = await context.params;
  if (!(await assertInstructorOwnsCourse(user.id, courseId))) {
    return NextResponse.json({ error: "Access denied to this course." }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const parsed = manualQuestionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid question input." },
      { status: 400 }
    );
  }

  const topic = await prisma.topic.findFirst({
    where: { id: parsed.data.topicId, courseId },
    select: { id: true },
  });
  if (!topic) {
    return NextResponse.json(
      { error: "Selected topic does not belong to this course." },
      { status: 400 }
    );
  }

  const created = await prisma.question.create({
    data: {
      courseId,
      topicId: parsed.data.topicId,
      materialId: parsed.data.materialId || null,
      createdById: user.id,
      prompt: parsed.data.prompt,
      options: parsed.data.options,
      correctOptionId: parsed.data.correctOptionId,
      explanation: parsed.data.explanation || null,
      sourceParagraph: parsed.data.sourceParagraph || null,
      difficulty: parsed.data.difficulty,
      source: "MANUAL",
      status: "DRAFT",
    },
    include: {
      topic: { select: { id: true, name: true } },
      material: { select: { id: true, title: true, type: true } },
    },
  });

  await logAudit({
    actorId: user.id,
    action: "QUESTION_CREATED_MANUAL",
    entityType: "QUESTION",
    entityId: created.id,
    metadata: { courseId, topicId: created.topicId, difficulty: created.difficulty },
    ipAddress: getClientIp(request),
  });

  return NextResponse.json({ question: created }, { status: 201 });
}

/** Clears this course's draft and rejected questions. Questions used in a test are kept. */
export async function DELETE(
  request: Request,
  context: { params: Promise<{ courseId: string }> }
) {
  const { user, error } = await requireApiRole(["INSTRUCTOR"]);
  if (error || !user) return error;

  const { courseId } = await context.params;
  if (!(await assertInstructorOwnsCourse(user.id, courseId))) {
    return NextResponse.json({ error: "Access denied to this course." }, { status: 403 });
  }

  const { count } = await prisma.question.deleteMany({
    where: { courseId, status: { in: ["DRAFT", "REJECTED"] }, assessmentQuestions: { none: {} } },
  });
  await logAudit({
    actorId: user.id,
    action: "QUESTION_DELETED",
    entityType: "COURSE",
    entityId: courseId,
    metadata: { courseId, count },
    ipAddress: getClientIp(request),
  });
  return NextResponse.json({ count });
}
