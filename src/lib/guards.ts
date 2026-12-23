import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth";

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  isActive: boolean;
  mustChangePassword: boolean;
}

/**
 * Verifies the HttpOnly JWT cookie AND confirms live DB account status (`isActive`).
 * Never trusts role/status solely from the token without checking PostgreSQL.
 */
export async function getSessionUser(): Promise<AuthenticatedUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const payload = await verifySessionToken(token);
  if (!payload) return null;

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      isActive: true,
      mustChangePassword: true,
    },
  });

  if (!user || !user.isActive) return null;
  return user;
}

export async function requireApiRole(allowedRoles: Role[]) {
  const user = await getSessionUser();
  if (!user) {
    return {
      user: null,
      error: NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      ),
    };
  }
  if (!allowedRoles.includes(user.role)) {
    return {
      user: null,
      error: NextResponse.json(
        { error: "You do not have permission to access this resource." },
        { status: 403 }
      ),
    };
  }
  return { user, error: null };
}

export async function assertInstructorOwnsCourse(
  userId: string,
  courseId: string
): Promise<boolean> {
  const assignment = await prisma.courseInstructor.findUnique({
    where: { courseId_instructorId: { courseId, instructorId: userId } },
    select: { courseId: true },
  });
  return Boolean(assignment);
}

export async function assertStudentEnrolled(
  userId: string,
  courseId: string
): Promise<boolean> {
  const enrollment = await prisma.enrollment.findUnique({
    where: { courseId_studentId: { courseId, studentId: userId } },
    select: { id: true },
  });
  return Boolean(enrollment);
}
