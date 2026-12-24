import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiRole, assertInstructorOwnsCourse } from "@/lib/guards";
import { AiServiceError, generateMcqQuestions } from "@/lib/ai/service";
import { logAudit, getClientIp } from "@/lib/audit";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireApiRole(["INSTRUCTOR"]);
  if (error || !user) return error;

  const { id } = await context.params;
  const existing = await prisma.question.findUnique({
    where: { id },
    include: {
      course: { select: { title: true } },
      topic: { select: { name: true } },
      material: { select: { title: true, textContent: true } },
    },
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

  try {
    const aiResult = await generateMcqQuestions({
      courseTitle: existing.course.title,
      topicName: existing.topic.name,
      difficulty: existing.difficulty,
      count: 1,
      materialTitle: existing.material?.title ?? null,
      materialExcerpt: existing.material?.textContent ?? null,
      avoidPrompt: existing.prompt,
    });

    const replacement = aiResult.data.questions[0];
    const updated = await prisma.question.update({
      where: { id },
      data: {
        prompt: replacement.prompt,
        options: replacement.options,
        correctOptionId: replacement.correctOptionId,
        explanation: replacement.explanation,
        sourceParagraph: replacement.sourceParagraph ?? null,
        source: "AI",
        // Always resets to DRAFT on regenerate so instructor must review again
        status: "DRAFT",
        reviewedById: null,
        reviewNote: null,
        aiProvider: aiResult.provider,
        aiModel: aiResult.model,
      },
      include: {
        topic: { select: { id: true, name: true } },
        material: { select: { id: true, title: true, type: true } },
      },
    });

    await logAudit({
      actorId: user.id,
      action: "QUESTION_REGENERATED",
      entityType: "QUESTION",
      entityId: updated.id,
      metadata: {
        courseId: existing.courseId,
        provider: aiResult.provider,
        model: aiResult.model,
      },
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({
      question: updated,
      provider: aiResult.provider,
      model: aiResult.model,
    });
  } catch (err) {
    if (err instanceof AiServiceError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status }
      );
    }
    console.error("[questions/regenerate] Unexpected error:", err);
    return NextResponse.json(
      { error: "Unable to regenerate question right now." },
      { status: 500 }
    );
  }
}
