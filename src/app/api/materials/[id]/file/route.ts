import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  getSessionUser,
  assertInstructorOwnsCourse,
  assertStudentEnrolled,
} from "@/lib/guards";
import { getPrivatePdfFromBlob, sanitizeFilename } from "@/lib/storage";

export const dynamic = "force-dynamic";

/**
 * Streams a private PDF material ONLY after verifying:
 * 1. Authenticated, active user session
 * 2. Role authorization:
 *    - ADMIN: allowed
 *    - INSTRUCTOR: must own the course
 *    - STUDENT: must be enrolled in the course
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const { id } = await context.params;
  const material = await prisma.material.findUnique({
    where: { id },
    select: {
      id: true,
      courseId: true,
      type: true,
      title: true,
      storageKey: true,
      url: true,
    },
  });

  if (!material || material.type !== "PDF") {
    return NextResponse.json({ error: "PDF material not found." }, { status: 404 });
  }

  // Enforce strict role + course ownership / enrolment authorization
  let allowed = false;
  if (user.role === "ADMIN") {
    allowed = true;
  } else if (user.role === "INSTRUCTOR") {
    allowed = await assertInstructorOwnsCourse(user.id, material.courseId);
  } else if (user.role === "STUDENT") {
    allowed = await assertStudentEnrolled(user.id, material.courseId);
  }

  if (!allowed) {
    return NextResponse.json(
      { error: "You do not have permission to access this file." },
      { status: 403 }
    );
  }

  const target = material.storageKey || material.url;
  if (!target) {
    return NextResponse.json({ error: "Stored file reference missing." }, { status: 404 });
  }

  try {
    const result = await getPrivatePdfFromBlob(target);
    if (!result || result.statusCode !== 200 || !result.stream) {
      return NextResponse.json({ error: "File not found in storage." }, { status: 404 });
    }

    const { searchParams } = new URL(request.url);
    const asDownload = searchParams.get("download") === "1";
    const safeName = sanitizeFilename(
      material.title.toLowerCase().endsWith(".pdf")
        ? material.title
        : `${material.title}.pdf`
    );

    return new NextResponse(result.stream, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${asDownload ? "attachment" : "inline"}; filename="${safeName}"`,
        "Content-Length": String(result.blob.size),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    if (message === "BLOB_NOT_CONFIGURED") {
      return NextResponse.json(
        { error: "Private Vercel Blob storage is not configured on this server." },
        { status: 503 }
      );
    }
    console.error("[materials/file] Private blob fetch error:", err);
    return NextResponse.json(
      { error: "Unable to retrieve this PDF right now." },
      { status: 500 }
    );
  }
}
