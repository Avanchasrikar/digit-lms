import { prisma } from "@/lib/db";

/** Grades once. The status check makes repeated or simultaneous calls safe. */
export async function finalizeAttempt(id: string) {
  await prisma.$transaction(async (tx) => {
    const now = new Date();
    const claimed = await tx.attempt.updateMany({
      where: { id, status: "IN_PROGRESS" },
      data: { status: "SUBMITTED", submittedAt: now, gradedAt: now },
    });
    if (claimed.count === 0) return;

    const attempt = await tx.attempt.findUniqueOrThrow({
      where: { id },
      include: { answers: true, assessment: { include: { questions: { include: { question: true } } } } },
    });
    let score = 0;
    let total = 0;
    for (const item of attempt.assessment.questions) {
      total += item.marks;
      const answer = attempt.answers.find((a) => a.questionId === item.questionId);
      const correct = answer?.selectedOptionId === item.question.correctOptionId;
      if (correct) score += item.marks;
      if (answer) {
        await tx.attemptAnswer.update({
          where: { id: answer.id },
          data: { isCorrect: correct, marksAwarded: correct ? item.marks : 0 },
        });
      }
    }
    await tx.attempt.update({
      where: { id },
      data: {
        status: now > attempt.endsAt ? "EXPIRED_GRADED" : "SUBMITTED",
        score,
        totalMarks: total,
        percentage: total ? Math.round((score / total) * 1000) / 10 : 0,
        passed: score >= attempt.assessment.passingMarks,
      },
    });
  }, { timeout: 20000 });
}

export async function finalizeExpired(filter: { studentId?: string; assessmentId?: string } = {}) {
  const due = await prisma.attempt.findMany({
    where: { ...filter, status: "IN_PROGRESS", endsAt: { lte: new Date() } },
    select: { id: true },
    take: 200,
  });
  for (const a of due) await finalizeAttempt(a.id);
}
