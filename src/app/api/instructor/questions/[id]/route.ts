import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiRole, assertInstructorOwnsCourse } from "@/lib/guards";
import { updateQuestionSchema } from "@/lib/validation/questions";
import { logAudit, getClientIp } from "@/lib/audit";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireApiRole(["INSTRUCTOR"]);
  if (error || !user) return error;

  const { id } = await context.params;
  const existing = await prisma.question.findUnique({
    where: { id },
    select: { id: true, courseId: true, status: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "Question not found." }, { status: 404 });
  }
  if (!(await assertInstructorOwnsCourse(user.id, existing.courseId))) {
    return NextResponse.json({ error: "Access denied." }, { status: 403 });
  }

  if (await prisma.assessmentQuestion.count({ where: { questionId: id } })) {
    return NextResponse.json({ error: "This question is used in a test and is locked." }, { status: 409 });
  }

  const body = await request.json().catch(() => null);
  const parsed = updateQuestionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid question update." },
      { status: 400 }
    );
  }

  if (parsed.data.topicId) {
    const topic = await prisma.topic.findFirst({
      where: { id: parsed.data.topicId, courseId: existing.courseId },
      select: { id: true },
    });
    if (!topic) {
      return NextResponse.json(
        { error: "Selected topic does not belong to this course." },
        { status: 400 }
      );
    }
  }

  const updated = await prisma.question.update({
    where: { id },
    data: {
      ...(parsed.data.topicId !== undefined ? { topicId: parsed.data.topicId } : {}),
      ...(parsed.data.prompt !== undefined ? { prompt: parsed.data.prompt } : {}),
      ...(parsed.data.options !== undefined ? { options: parsed.data.options } : {}),
      ...(parsed.data.correctOptionId !== undefined
        ? { correctOptionId: parsed.data.correctOptionId }
        : {}),
      ...(parsed.data.explanation !== undefined
        ? { explanation: parsed.data.explanation }
        : {}),
      ...(parsed.data.sourceParagraph !== undefined
        ? { sourceParagraph: parsed.data.sourceParagraph }
        : {}),
      ...(parsed.data.difficulty !== undefined
        ? { difficulty: parsed.data.difficulty }
        : {}),
      // Editing returns question to DRAFT so changes are explicitly reviewed before publishing
      status: "DRAFT",
      reviewedById: null,
    },
    include: {
      topic: { select: { id: true, name: true } },
      material: { select: { id: true, title: true, type: true } },
    },
  });

  await logAudit({
    actorId: user.id,
    action: "QUESTION_EDITED",
    entityType: "QUESTION",
    entityId: updated.id,
    metadata: { courseId: existing.courseId },
    ipAddress: getClientIp(request),
  });

  return NextResponse.json({ question: updated });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireApiRole(["INSTRUCTOR"]);
  if (error || !user) return error;

  const { id } = await context.params;
  const existing = await prisma.question.findUnique({
    where: { id },
    include: { _count: { select: { assessmentQuestions: true } } },
  });
  if (!existing) {
    return NextResponse.json({ error: "Question not found." }, { status: 404 });
  }
  if (!(await assertInstructorOwnsCourse(user.id, existing.courseId))) {
    return NextResponse.json({ error: "Access denied." }, { status: 403 });
  }
  if (existing._count.assessmentQuestions > 0) {
    return NextResponse.json(
      { error: "Cannot delete a question already attached to an assessment." },
      { status: 409 }
    );
  }

  await prisma.question.delete({ where: { id } });

  await logAudit({
    actorId: user.id,
    action: "QUESTION_DELETED",
    entityType: "QUESTION",
    entityId: id,
    metadata: { courseId: existing.courseId },
    ipAddress: getClientIp(request),
  });

  return NextResponse.json({ ok: true });
}
