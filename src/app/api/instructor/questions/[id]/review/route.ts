import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiRole, assertInstructorOwnsCourse } from "@/lib/guards";
import { reviewQuestionSchema } from "@/lib/validation/questions";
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
    select: { id: true, courseId: true },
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
  const parsed = reviewQuestionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid review decision." },
      { status: 400 }
    );
  }

  const updated = await prisma.question.update({
    where: { id },
    data: {
      status: parsed.data.decision,
      reviewedById: user.id,
      reviewNote: parsed.data.reviewNote || null,
    },
    include: {
      topic: { select: { id: true, name: true } },
      material: { select: { id: true, title: true, type: true } },
      reviewedBy: { select: { name: true } },
    },
  });

  await logAudit({
    actorId: user.id,
    action:
      parsed.data.decision === "APPROVED"
        ? "QUESTION_APPROVED"
        : "QUESTION_REJECTED",
    entityType: "QUESTION",
    entityId: id,
    metadata: { courseId: existing.courseId },
    ipAddress: getClientIp(request),
  });

  return NextResponse.json({ question: updated });
}
