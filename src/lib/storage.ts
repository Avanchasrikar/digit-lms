import { put, del } from "@vercel/blob";
import { extractText, getDocumentProxy } from "unpdf";

export const MAX_PDF_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export function isBlobConfigured(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

/**
 * Validates PDF magic bytes ("%PDF-") so renamed non-PDF files are rejected.
 */
export function hasPdfMagicBytes(buffer: Buffer | Uint8Array): boolean {
  if (buffer.length < 5) return false;
  return (
    buffer[0] === 0x25 && // %
    buffer[1] === 0x50 && // P
    buffer[2] === 0x44 && // D
    buffer[3] === 0x46 && // F
    buffer[4] === 0x2d // -
  );
}

export function sanitizeFilename(name: string): string {
  return name
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/_+/g, "_")
    .slice(0, 80);
}

export async function uploadPdfToBlob(params: {
  courseId: string;
  filename: string;
  data: Buffer;
}): Promise<{ url: string; storageKey: string }> {
  if (!isBlobConfigured()) {
    throw new Error("BLOB_NOT_CONFIGURED");
  }
  const safeName = sanitizeFilename(params.filename || "material.pdf");
  const storageKey = `courses/${params.courseId}/${Date.now()}-${safeName}`;
  const blob = await put(storageKey, params.data, {
    access: "public",
    contentType: "application/pdf",
    addRandomSuffix: true,
  });
  return { url: blob.url, storageKey: blob.pathname };
}

export async function deleteBlobSafe(url: string | null | undefined): Promise<void> {
  if (!url || !isBlobConfigured()) return;
  try {
    await del(url);
  } catch (err) {
    console.warn("[storage] Failed to delete blob:", err);
  }
}

/**
 * Extracts plain text from an uploaded PDF buffer in memory for AI question grounding.
 * Returns null if the PDF contains no selectable text (e.g. scanned image).
 */
export async function extractPdfTextSafe(buffer: Buffer): Promise<string | null> {
  try {
    const pdf = await getDocumentProxy(new Uint8Array(buffer));
    const result = await extractText(pdf, { mergePages: true });
    const cleaned = (result.text ?? "")
      .replace(/\0/g, "")
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    if (!cleaned) return null;
    // Cap at 150k chars to keep DB rows fast and predictable
    return cleaned.slice(0, 150_000);
  } catch (err) {
    console.warn("[storage] PDF text extraction warning:", err);
    return null;
  }
}
