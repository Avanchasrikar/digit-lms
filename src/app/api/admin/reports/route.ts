import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiRole } from "@/lib/guards";
import { buildCsv } from "@/lib/csv";

export async function GET(request: Request) {
  const { error } = await requireApiRole(["ADMIN"]);
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const type = searchParams.get("type") || "users";

  let csv = "";
  let filename = `digit-lms-${type}.csv`;

  if (type === "users") {
    const users = await prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      include: { _count: { select: { enrollments: true, taughtCourses: true } } },
    });
    csv = buildCsv(
      ["Name", "Email", "Role", "Status", "Enrolments", "Assigned Courses", "Last Login (UTC)"],
      users.map((u) => [
        u.name,
        u.email,
        u.role,
        u.isActive ? "ACTIVE" : "INACTIVE",
        u._count.enrollments,
        u._count.taughtCourses,
        u.lastLoginAt?.toISOString() ?? "",
      ])
    );
  } else if (type === "courses") {
    const courses = await prisma.course.findMany({
      orderBy: { code: "asc" },
      include: {
        instructors: { include: { instructor: { select: { name: true } } } },
        _count: { select: { enrollments: true, topics: true, materials: true, assessments: true } },
      },
    });
    csv = buildCsv(
      ["Code", "Title", "Status", "Instructors", "Enrolled Students", "Topics", "Materials", "Assessments"],
      courses.map((c) => [
        c.code,
        c.title,
        c.isActive ? "ACTIVE" : "INACTIVE",
        c.instructors.map((i) => i.instructor.name).join("; "),
        c._count.enrollments,
        c._count.topics,
        c._count.materials,
        c._count.assessments,
      ])
    );
  } else if (type === "enrollments") {
    const enrollments = await prisma.enrollment.findMany({
      orderBy: { enrolledAt: "desc" },
      include: {
        course: { select: { code: true, title: true } },
        student: { select: { name: true, email: true, isActive: true } },
      },
    });
    csv = buildCsv(
      ["Course Code", "Course Title", "Student Name", "Student Email", "Student Status", "Enrolled At (UTC)"],
      enrollments.map((e) => [
        e.course.code,
        e.course.title,
        e.student.name,
        e.student.email,
        e.student.isActive ? "ACTIVE" : "INACTIVE",
        e.enrolledAt.toISOString(),
      ])
    );
  } else if (type === "activity") {
    const logs = await prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 1000,
      include: { actor: { select: { name: true, email: true, role: true } } },
    });
    csv = buildCsv(
      ["Timestamp (UTC)", "Action", "Actor", "Role", "Entity Type", "Entity ID", "IP Address"],
      logs.map((l) => [
        l.createdAt.toISOString(),
        l.action,
        l.actor?.name ?? "System",
        l.actor?.role ?? "",
        l.entityType,
        l.entityId ?? "",
        l.ipAddress ?? "",
      ])
    );
  } else {
    return NextResponse.json({ error: "Unknown report type." }, { status: 400 });
  }

  filename = `digit-lms-${type}-${new Date().toISOString().slice(0, 10)}.csv`;
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
