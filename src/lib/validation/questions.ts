import { z } from "zod";
import { OptionSchema } from "@/lib/ai/schemas";

const validOptionsBlock = z
  .array(OptionSchema)
  .length(4, "Provide exactly 4 options (A, B, C, D).")
  .superRefine((opts, ctx) => {
    const ids = new Set(opts.map((o) => o.id));
    if (ids.size !== 4) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Options must have IDs A, B, C, and D.",
      });
    }
    const texts = new Set(
      opts.map((o) => o.text.trim().toLowerCase().replace(/\s+/g, " "))
    );
    if (texts.size !== 4) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "All 4 options must be different.",
      });
    }
  });

export const manualQuestionSchema = z.object({
  topicId: z.string().trim().min(1, "Select a topic."),
  materialId: z.string().trim().optional().nullable(),
  prompt: z.string().trim().min(10, "Question prompt must be at least 10 characters.").max(1500),
  options: validOptionsBlock,
  correctOptionId: z.enum(["A", "B", "C", "D"]),
  explanation: z.string().trim().max(1000).optional().nullable(),
  sourceParagraph: z.string().trim().max(1200).optional().nullable(),
  difficulty: z.enum(["EASY", "MEDIUM", "HARD"]),
});

export const updateQuestionSchema = manualQuestionSchema.partial();

export const generateQuestionsRequestSchema = z.object({
  topicId: z.string().trim().min(1, "Select a topic."),
  difficulty: z.enum(["EASY", "MEDIUM", "HARD"]),
  count: z.number().int().min(1).max(8).default(3),
  materialId: z.string().trim().optional().nullable(),
  focusNotes: z.string().trim().max(400).optional().nullable(),
});

export const reviewQuestionSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  reviewNote: z.string().trim().max(400).optional().nullable(),
});

/**
 * Business rule guard (also called by Phase 4 assessment publishing):
 * ONLY APPROVED questions may be attached to or published in an assessment.
 */
export function findUnapprovedQuestionIds(
  questions: Array<{ id: string; status: string }>
): string[] {
  return questions.filter((q) => q.status !== "APPROVED").map((q) => q.id);
}
