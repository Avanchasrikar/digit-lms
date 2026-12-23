import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiRole, assertInstructorOwnsCourse } from "@/lib/guards";
import { deleteBlobSafe } from "@/lib/storage";
import { logAudit, getClientIp } from "@/lib/audit";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireApiRole(["INSTRUCTOR"]);
  if (error || !user) return error;

  const { id } = await context.params;
  const material = await prisma.material.findUnique({
    where: { id },
    select: { id: true, courseId: true, type: true, url: true, storageKey: true, title: true },
  });
  if (!material) {
    return NextResponse.json({ error: "Material not found." }, { status: 404 });
  }

  if (!(await assertInstructorOwnsCourse(user.id, material.courseId))) {
    return NextResponse.json({ error: "Access denied to this course material." }, { status: 403 });
  }

  if (material.type === "PDF" && (material.storageKey || material.url)) {
    await deleteBlobSafe(material.storageKey || material.url);
  }

  await prisma.material.delete({ where: { id: material.id } });

  await logAudit({
    actorId: user.id,
    action: "MATERIAL_DELETED",
    entityType: "MATERIAL",
    entityId: material.id,
    metadata: { courseId: material.courseId, type: material.type, title: material.title },
    ipAddress: getClientIp(request),
  });

  return NextResponse.json({ ok: true });
}
