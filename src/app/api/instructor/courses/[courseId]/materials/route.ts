import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiRole, assertInstructorOwnsCourse } from "@/lib/guards";
import {
  MAX_PDF_SIZE_BYTES,
  hasPdfMagicBytes,
  isBlobConfigured,
  uploadPdfToBlob,
  extractPdfTextSafe,
  getAuthorizedMaterialFileUrl,
} from "@/lib/storage";
import {
  createNotesMaterialSchema,
  createVideoMaterialSchema,
} from "@/lib/validation/materials";
import { logAudit, getClientIp } from "@/lib/audit";

export async function GET(
  _request: Request,
  context: { params: Promise<{ courseId: string }> }
) {
  const { user, error } = await requireApiRole(["INSTRUCTOR"]);
  if (error || !user) return error;

  const { courseId } = await context.params;
  if (!(await assertInstructorOwnsCourse(user.id, courseId))) {
    return NextResponse.json({ error: "Access denied to this course." }, { status: 403 });
  }

  const [course, materials] = await Promise.all([
    prisma.course.findUnique({
      where: { id: courseId },
      include: { topics: { orderBy: { orderIndex: "asc" } } },
    }),
    prisma.material.findMany({
      where: { courseId },
      orderBy: { createdAt: "desc" },
      include: {
        topic: { select: { id: true, name: true } },
        uploadedBy: { select: { name: true } },
      },
    }),
  ]);

  if (!course) return NextResponse.json({ error: "Course not found." }, { status: 404 });

  return NextResponse.json({
    course,
    materials: materials.map((m) => ({
      id: m.id,
      title: m.title,
      type: m.type,
      description: m.description,
      // Never expose raw private Blob URLs or storage keys to the browser
      url: m.type === "PDF" ? getAuthorizedMaterialFileUrl(m.id) : m.url,
      fileSizeBytes: m.fileSizeBytes,
      createdAt: m.createdAt,
      topic: m.topic,
      uploadedBy: m.uploadedBy,
      hasExtractedText: Boolean(m.textContent && m.textContent.trim().length > 0),
    })),
    blobConfigured: isBlobConfigured(),
    maxPdfSizeBytes: MAX_PDF_SIZE_BYTES,
  });
}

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

  const contentType = request.headers.get("content-type") || "";
  const ip = getClientIp(request);

  // Branch A: Multipart PDF upload -> Vercel Blob + in-memory PDF text extraction
  if (contentType.includes("multipart/form-data")) {
    if (!isBlobConfigured()) {
      return NextResponse.json(
        {
          error:
            "Vercel Blob is not configured yet. Add BLOB_READ_WRITE_TOKEN in Vercel Storage & .env.local to enable PDF uploads.",
        },
        { status: 503 }
      );
    }

    const formData = await request.formData().catch(() => null);
    const file = formData?.get("file");
    const title = String(formData?.get("title") || "").trim();
    const description = String(formData?.get("description") || "").trim() || null;
    const topicIdRaw = String(formData?.get("topicId") || "").trim() || null;

    if (title.length < 2 || title.length > 140) {
      return NextResponse.json(
        { error: "Title must be between 2 and 140 characters." },
        { status: 400 }
      );
    }
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Please attach a PDF file." }, { status: 400 });
    }
    if (file.size === 0 || file.size > MAX_PDF_SIZE_BYTES) {
      return NextResponse.json(
        { error: "PDF file must be between 1 byte and 4 MB." },
        { status: 400 }
      );
    }
    if (
      !file.name.toLowerCase().endsWith(".pdf") ||
      (file.type && file.type !== "application/pdf")
    ) {
      return NextResponse.json(
        { error: "Only valid PDF (.pdf) files are accepted." },
        { status: 400 }
      );
    }

    if (topicIdRaw) {
      const topic = await prisma.topic.findFirst({
        where: { id: topicIdRaw, courseId },
        select: { id: true },
      });
      if (!topic) {
        return NextResponse.json({ error: "Selected topic does not belong to this course." }, { status: 400 });
      }
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (!hasPdfMagicBytes(buffer)) {
      return NextResponse.json(
        { error: "Uploaded file is not a valid PDF (header mismatch)." },
        { status: 400 }
      );
    }

    try {
      const [{ url, storageKey }, extractedText] = await Promise.all([
        uploadPdfToBlob({ courseId, filename: file.name, data: buffer }),
        extractPdfTextSafe(buffer),
      ]);

      const material = await prisma.material.create({
        data: {
          courseId,
          topicId: topicIdRaw,
          uploadedById: user.id,
          title,
          type: "PDF",
          description,
          url,
          storageKey,
          mimeType: "application/pdf",
          fileSizeBytes: buffer.length,
          textContent: extractedText,
        },
        include: { topic: { select: { id: true, name: true } } },
      });

      await logAudit({
        actorId: user.id,
        action: "MATERIAL_PDF_UPLOADED",
        entityType: "MATERIAL",
        entityId: material.id,
        metadata: { courseId, sizeBytes: buffer.length, textExtracted: Boolean(extractedText) },
        ipAddress: ip,
      });

      return NextResponse.json(
        {
          material: {
            id: material.id,
            title: material.title,
            type: material.type,
            description: material.description,
            url: getAuthorizedMaterialFileUrl(material.id),
            fileSizeBytes: material.fileSizeBytes,
            createdAt: material.createdAt,
            topic: material.topic,
            hasExtractedText: Boolean(extractedText),
          },
        },
        { status: 201 }
      );
    } catch (err) {
      console.error("[materials/pdf] Upload error:", err);
      return NextResponse.json(
        { error: "Failed to upload PDF to Vercel Blob storage." },
        { status: 500 }
      );
    }
  }

  // Branch B: JSON body (NOTES or VIDEO_LINK)
  const body = await request.json().catch(() => null);
  const type = body?.type;

  if (type === "NOTES") {
    const parsed = createNotesMaterialSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid notes input." },
        { status: 400 }
      );
    }
    if (parsed.data.topicId) {
      const topic = await prisma.topic.findFirst({
        where: { id: parsed.data.topicId, courseId },
        select: { id: true },
      });
      if (!topic) {
        return NextResponse.json({ error: "Selected topic does not belong to this course." }, { status: 400 });
      }
    }
    const material = await prisma.material.create({
      data: {
        courseId,
        topicId: parsed.data.topicId || null,
        uploadedById: user.id,
        title: parsed.data.title,
        type: "NOTES",
        description: parsed.data.description || null,
        textContent: parsed.data.textContent,
      },
      include: { topic: { select: { id: true, name: true } } },
    });

    await logAudit({
      actorId: user.id,
      action: "MATERIAL_NOTES_CREATED",
      entityType: "MATERIAL",
      entityId: material.id,
      metadata: { courseId },
      ipAddress: ip,
    });

    return NextResponse.json({ material: { ...material, hasExtractedText: true } }, { status: 201 });
  }

  if (type === "VIDEO_LINK") {
    const parsed = createVideoMaterialSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid video link." },
        { status: 400 }
      );
    }
    if (parsed.data.topicId) {
      const topic = await prisma.topic.findFirst({
        where: { id: parsed.data.topicId, courseId },
        select: { id: true },
      });
      if (!topic) {
        return NextResponse.json({ error: "Selected topic does not belong to this course." }, { status: 400 });
      }
    }
    const material = await prisma.material.create({
      data: {
        courseId,
        topicId: parsed.data.topicId || null,
        uploadedById: user.id,
        title: parsed.data.title,
        type: "VIDEO_LINK",
        description: parsed.data.description || null,
        url: parsed.data.url,
      },
      include: { topic: { select: { id: true, name: true } } },
    });

    await logAudit({
      actorId: user.id,
      action: "MATERIAL_VIDEO_ADDED",
      entityType: "MATERIAL",
      entityId: material.id,
      metadata: { courseId },
      ipAddress: ip,
    });

    return NextResponse.json({ material: { ...material, hasExtractedText: false } }, { status: 201 });
  }

  return NextResponse.json({ error: "Unsupported material type." }, { status: 400 });
}
