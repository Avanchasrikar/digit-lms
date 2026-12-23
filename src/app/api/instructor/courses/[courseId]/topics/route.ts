import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiRole, assertInstructorOwnsCourse } from "@/lib/guards";
import { createTopicSchema } from "@/lib/validation/admin";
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
  const parsed = createTopicSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid topic input." },
      { status: 400 }
    );
  }

  const existing = await prisma.topic.findUnique({
    where: { courseId_name: { courseId, name: parsed.data.name } },
    select: { id: true },
  });
  if (existing) {
    return NextResponse.json({ error: "That topic already exists in this course." }, { status: 409 });
  }

  const maxOrder = await prisma.topic.count({ where: { courseId } });
  const topic = await prisma.topic.create({
    data: {
      courseId,
      name: parsed.data.name,
      description: parsed.data.description || null,
      orderIndex: maxOrder,
    },
  });

  await logAudit({
    actorId: user.id,
    action: "TOPIC_CREATED",
    entityType: "TOPIC",
    entityId: topic.id,
    metadata: { courseId, name: topic.name },
    ipAddress: getClientIp(request),
  });

  return NextResponse.json({ topic }, { status: 201 });
}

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

  const { searchParams } = new URL(request.url);
  const topicId = searchParams.get("topicId");
  if (!topicId) {
    return NextResponse.json({ error: "topicId query param required." }, { status: 400 });
  }

  const questionCount = await prisma.question.count({ where: { topicId, courseId } });
  if (questionCount > 0) {
    return NextResponse.json(
      { error: "Cannot delete a topic that already has questions linked to it." },
      { status: 409 }
    );
  }

  await prisma.topic.deleteMany({ where: { id: topicId, courseId } });
  return NextResponse.json({ ok: true });
}
