import { config } from "dotenv";
// Load .env.local first (without overriding real shell/CI env vars), then fall back to .env
config({ path: ".env.local", override: false });
config({ override: false });

import { PrismaClient, Role, Difficulty } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding DIGIT innovations LMS (Phase 1 foundation)...");

  // Fictional demo credentials (documented in README)
  const adminHash = await bcrypt.hash("Admin@Digit2026!", 12);
  const instructorHash = await bcrypt.hash("Teach@Digit2026!", 12);
  const studentHash = await bcrypt.hash("Learn@Digit2026!", 12);

  const admin = await prisma.user.upsert({
    where: { email: "admin@digitlms.demo" },
    update: {},
    create: {
      email: "admin@digitlms.demo",
      name: "Meera Nair (Admin)",
      passwordHash: adminHash,
      role: Role.ADMIN,
      isActive: true,
    },
  });

  const instructor = await prisma.user.upsert({
    where: { email: "instructor@digitlms.demo" },
    update: {},
    create: {
      email: "instructor@digitlms.demo",
      name: "Arjun Kulkarni",
      passwordHash: instructorHash,
      role: Role.INSTRUCTOR,
      isActive: true,
    },
  });

  const instructor2 = await prisma.user.upsert({
    where: { email: "priya.verma@digitlms.demo" },
    update: {},
    create: {
      email: "priya.verma@digitlms.demo",
      name: "Priya Verma",
      passwordHash: instructorHash,
      role: Role.INSTRUCTOR,
      isActive: true,
    },
  });

  const student = await prisma.user.upsert({
    where: { email: "student@digitlms.demo" },
    update: {},
    create: {
      email: "student@digitlms.demo",
      name: "Rohan Deshmukh",
      passwordHash: studentHash,
      role: Role.STUDENT,
      isActive: true,
    },
  });

  const student2 = await prisma.user.upsert({
    where: { email: "ananya.rao@digitlms.demo" },
    update: {},
    create: {
      email: "ananya.rao@digitlms.demo",
      name: "Ananya Rao",
      passwordHash: studentHash,
      role: Role.STUDENT,
      isActive: true,
    },
  });

  const dsaCourse = await prisma.course.upsert({
    where: { code: "CS-201" },
    update: {},
    create: {
      code: "CS-201",
      title: "Data Structures & Algorithms",
      description:
        "Core algorithmic thinking covering arrays, linked lists, trees, graphs, and dynamic programming.",
    },
  });

  const webCourse = await prisma.course.upsert({
    where: { code: "WD-301" },
    update: {},
    create: {
      code: "WD-301",
      title: "Full-Stack TypeScript & SQL",
      description:
        "Modern web engineering with Next.js App Router, REST APIs, PostgreSQL indexing, and security fundamentals.",
    },
  });

  await prisma.courseInstructor.upsert({
    where: {
      courseId_instructorId: { courseId: dsaCourse.id, instructorId: instructor.id },
    },
    update: {},
    create: { courseId: dsaCourse.id, instructorId: instructor.id },
  });

  await prisma.courseInstructor.upsert({
    where: {
      courseId_instructorId: { courseId: webCourse.id, instructorId: instructor2.id },
    },
    update: {},
    create: { courseId: webCourse.id, instructorId: instructor2.id },
  });

  for (const [courseId, studentId] of [
    [dsaCourse.id, student.id],
    [webCourse.id, student.id],
    [dsaCourse.id, student2.id],
  ]) {
    await prisma.enrollment.upsert({
      where: { courseId_studentId: { courseId, studentId } },
      update: {},
      create: { courseId, studentId },
    });
  }

  const dsaTopics = [
    "Arrays & Hashing",
    "Binary Trees",
    "Dynamic Programming",
    "Graphs & BFS/DFS",
  ];
  for (let i = 0; i < dsaTopics.length; i++) {
    await prisma.topic.upsert({
      where: { courseId_name: { courseId: dsaCourse.id, name: dsaTopics[i] } },
      update: {},
      create: {
        courseId: dsaCourse.id,
        name: dsaTopics[i],
        orderIndex: i,
      },
    });
  }

  const webTopics = [
    "HTTP & Authentication",
    "SQL Indexing & Transactions",
    "React & App Router",
  ];
  for (let i = 0; i < webTopics.length; i++) {
    await prisma.topic.upsert({
      where: { courseId_name: { courseId: webCourse.id, name: webTopics[i] } },
      update: {},
      create: {
        courseId: webCourse.id,
        name: webTopics[i],
        orderIndex: i,
      },
    });
  }

  // Starter badges
  const badges = [
    {
      code: "FIRST_PASS",
      name: "First Milestone",
      description: "Passed your first published course assessment.",
      iconKey: "award",
    },
    {
      code: "STREAK_7",
      name: "7-Day Consistency",
      description: "Maintained a 7-day learning streak (IST).",
      iconKey: "flame",
    },
    {
      code: "DEBUG_HUNTER",
      name: "Bug Hunter",
      description: "Scored 80 or above on an AI Debug Round problem.",
      iconKey: "bug",
    },
  ];
  for (const b of badges) {
    await prisma.badge.upsert({
      where: { code: b.code },
      update: {},
      create: b,
    });
  }

  // Seed one initial verified debug problem so schema relationships are exercised early
  const existingDebug = await prisma.debugProblem.findFirst({
    where: { title: "Off-by-One Binary Search" },
  });
  if (!existingDebug) {
    await prisma.debugProblem.create({
      data: {
        title: "Off-by-One Binary Search",
        language: "typescript",
        difficulty: Difficulty.MEDIUM,
        description:
          "This binary search function should return the index of target in a sorted ascending array, or -1 if missing. Some inputs cause an infinite loop or miss the final element.",
        buggyCode: [
          "1: function binarySearch(nums: number[], target: number): number {",
          "2:   let left = 0;",
          "3:   let right = nums.length;",
          "4:   while (left < right) {",
          "5:     const mid = Math.floor((left + right) / 2);",
          "6:     if (nums[mid] === target) return mid;",
          "7:     if (nums[mid] < target) left = mid;",
          "8:     else right = mid - 1;",
          "9:   }",
          "10:  return -1;",
          "11: }",
        ].join("\n"),
        faultyLines: [3, 4, 7],
        referenceFix:
          "Initialize right = nums.length - 1, use while (left <= right), and advance left = mid + 1 when nums[mid] < target.",
        explanationNotes:
          "Using right = nums.length with closed-interval decrement right = mid - 1 mixes interval conventions, while left = mid fails to shrink the search space when left + 1 === right.",
        verified: true,
      },
    });
  }

  // Seed an initial audit record so Activity Log is immediately non-empty
  const seedAuditCount = await prisma.auditLog.count({
    where: { action: "SEED_INITIALIZED" },
  });
  if (seedAuditCount === 0) {
    await prisma.auditLog.create({
      data: {
        actorId: admin.id,
        action: "SEED_INITIALIZED",
        entityType: "SYSTEM",
        metadata: { phase: 1, courses: 2, demoUsers: 5 },
      },
    });
  }

  console.log("Seed complete.");
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
