import { z } from "zod";

function isSafeHttpsUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

export const createNotesMaterialSchema = z.object({
  type: z.literal("NOTES"),
  title: z.string().trim().min(2, "Title is required.").max(140),
  topicId: z.string().trim().optional().nullable(),
  description: z.string().trim().max(500).optional().nullable(),
  textContent: z
    .string()
    .trim()
    .min(20, "Notes must be at least 20 characters.")
    .max(100_000),
});

export const createVideoMaterialSchema = z.object({
  type: z.literal("VIDEO_LINK"),
  title: z.string().trim().min(2, "Title is required.").max(140),
  topicId: z.string().trim().optional().nullable(),
  description: z.string().trim().max(500).optional().nullable(),
  url: z
    .string()
    .trim()
    .url("Enter a valid video URL.")
    .refine(isSafeHttpsUrl, "Only http/https video links are allowed."),
});

/**
 * Extracts a safe YouTube or Vimeo embed URL for preview when applicable.
 */
export function getVideoEmbedUrl(rawUrl: string | null): string | null {
  if (!rawUrl) return null;
  try {
    const u = new URL(rawUrl);
    if (u.hostname.includes("youtube.com")) {
      const v = u.searchParams.get("v");
      return v ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(v)}` : null;
    }
    if (u.hostname === "youtu.be") {
      const id = u.pathname.replace("/", "").trim();
      return id ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` : null;
    }
    if (u.hostname.includes("vimeo.com")) {
      const id = u.pathname.split("/").filter(Boolean)[0];
      return id && /^\d+$/.test(id) ? `https://player.vimeo.com/video/${id}` : null;
    }
    return null;
  } catch {
    return null;
  }
}
