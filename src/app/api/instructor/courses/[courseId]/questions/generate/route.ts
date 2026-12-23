import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiRole, assertInstructorOwnsCourse } from "@/lib/guards";
import { AiServiceError, generateMcqQuestions } from "@/lib/ai/service";
import { generateQuestionsRequestSchema } from "@/lib/validation/questions";
import { logAudit, getClientIp } from "@/lib/audit";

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
  const parsed = generateQuestionsRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid generation settings." },
      { status: 400 }
    );
  }

  const [course, topic, material] = await Promise.all([
    prisma.course.findUnique({ where: { id: courseId }, select: { id: true, title: true } }),
    prisma.topic.findFirst({
      where: { id: parsed.data.topicId, courseId },
      select: { id: true, name: true },
    }),
    parsed.data.materialId
      ? prisma.material.findFirst({
          where: { id: parsed.data.materialId, courseId },
          select: { id: true, title: true, textContent: true },
        })
      : Promise.resolve(null),
  ]);

  if (!course || !topic) {
    return NextResponse.json(
      { error: "Course or selected topic was not found." },
      { status: 400 }
    );
  }

  if (parsed.data.materialId && (!material || !material.textContent?.trim())) {
    return NextResponse.json(
      { error: "Selected material has no extracted text to generate questions from." },
      { status: 400 }
    );
  }

  try {
    const aiResult = await generateMcqQuestions({
      courseTitle: course.title,
      topicName: topic.name,
      difficulty: parsed.data.difficulty,
      count: parsed.data.count,
      materialTitle: material?.title ?? null,
      materialExcerpt: material?.textContent ?? null,
      focusNotes: parsed.data.focusNotes ?? null,
    });

    // Save every AI-generated question strictly as DRAFT until instructor approves
    const created = await prisma.$transaction(
      aiResult.data.questions.map((q) =>
        prisma.question.create({
          data: {
            courseId,
            topicId: topic.id,
            materialId: material?.id ?? null,
            createdById: user.id,
            prompt: q.prompt,
            options: q.options,
            correctOptionId: q.correctOptionId,
            explanation: q.explanation,
            sourceParagraph: q.sourceParagraph ?? null,
            difficulty: parsed.data.difficulty,
            source: "AI",
            status: "DRAFT",
            aiProvider: aiResult.provider,
            aiModel: aiResult.model,
          },
          include: {
            topic: { select: { id: true, name: true } },
            material: { select: { id: true, title: true, type: true } },
          },
        })
      )
    );

    await logAudit({
      actorId: user.id,
      action: "AI_QUESTIONS_GENERATED",
      entityType: "COURSE",
      entityId: courseId,
      metadata: {
        count: created.length,
        topic: topic.name,
        difficulty: parsed.data.difficulty,
        provider: aiResult.provider,
        model: aiResult.model,
        materialId: material?.id ?? null,
      },
      ipAddress: getClientIp(request),
    });

    return NextResponse.json(
      {
        questions: created,
        provider: aiResult.provider,
        model: aiResult.model,
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof AiServiceError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status }
      );
    }
    console.error("[questions/generate] Unexpected error:", err);
    return NextResponse.json(
      { error: "Unable to generate questions right now. Please try again." },
      { status: 500 }
    );
  }
}
