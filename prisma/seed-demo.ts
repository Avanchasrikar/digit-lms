/** Adds fictional completed results. Safe to run more than once; deletes nothing. */
import { config } from "dotenv";
import { PrismaClient } from "@prisma/client";

config({ path: ".env.local" });
const prisma = new PrismaClient();
const TITLE = "Demo: DSA Checkpoint";

async function main() {
  if (await prisma.assessment.findFirst({ where: { title: TITLE } })) return console.log("Demo results already exist.");
  const course = await prisma.course.findUniqueOrThrow({ where: { code: "CS-201" }, include: { topics: { orderBy: { orderIndex: "asc" } } } });
  const teacher = await prisma.user.findUniqueOrThrow({ where: { email: "instructor@digitlms.demo" } });
  const students = await prisma.user.findMany({ where: { email: { in: ["student@digitlms.demo", "ananya.rao@digitlms.demo"] } }, orderBy: { email: "desc" } });
  const [first, second] = course.topics;
  const bank = [
    [first, "Average time to look up a key in a good hash table?", "O(1)", "O(n)", "O(log n)", "O(n log n)"],
    [first, "Index of the first element in a zero-indexed array?", "0", "1", "-1", "The array length"],
    [second, "Which structure does breadth-first search use?", "Queue", "Stack", "Heap", "Hash set only"],
    [second, "Which structure does depth-first search rely on?", "Stack", "Queue", "Priority queue", "Linked hash map"],
  ] as const;
  const ids = ["A", "B", "C", "D"];
  const questions = [];
  for (const [topic, prompt, ...options] of bank) {
    questions.push(await prisma.question.create({
      data: {
        courseId: course.id, topicId: topic.id, createdById: teacher.id, reviewedById: teacher.id,
        prompt, options: options.map((text, i) => ({ id: ids[i], text })), correctOptionId: "A",
        difficulty: "EASY", status: "APPROVED",
      },
    }));
  }
  const past = new Date(Date.now() - 86400000);
  const test = await prisma.assessment.create({
    data: {
      courseId: course.id, createdById: teacher.id, title: TITLE, durationMinutes: 10, passingMarks: 2,
      totalMarks: 4, easyCount: 4, opensAt: past, closesAt: past, isPublished: true,
      publishedAt: past, resultsReleasedAt: past,
      questions: { create: questions.map((q, i) => ({ questionId: q.id, orderIndex: i })) },
    },
  });
  // First student is weak in the second topic; the other does well
  const picks = [["A", "A", "B", "C"], ["A", "B", "A", "A"]];
  for (const [n, student] of students.entries()) {
    await prisma.enrollment.upsert({
      where: { courseId_studentId: { courseId: course.id, studentId: student.id } },
      update: {}, create: { courseId: course.id, studentId: student.id },
    });
    const score = picks[n].filter((p) => p === "A").length;
    await prisma.attempt.create({
      data: {
        assessmentId: test.id, studentId: student.id, status: "SUBMITTED", shuffleSeed: "demo",
        questionOrder: questions.map((q) => q.id),
        optionOrders: Object.fromEntries(questions.map((q) => [q.id, ids])),
        startedAt: past, endsAt: past, submittedAt: past, gradedAt: past,
        score, totalMarks: 4, percentage: score * 25, passed: score >= 2,
        answers: { create: questions.map((q, i) => ({ questionId: q.id, selectedOptionId: picks[n][i], isCorrect: picks[n][i] === "A", marksAwarded: picks[n][i] === "A" ? 1 : 0 })) },
      },
    });
  }
  console.log("Demo results added.");
}

main().finally(() => prisma.$disconnect());
