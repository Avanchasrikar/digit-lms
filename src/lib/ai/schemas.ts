import { z } from "zod";

export const OptionSchema = z.object({
  id: z.enum(["A", "B", "C", "D"]),
  text: z.string().trim().min(1, "Option text cannot be empty.").max(400),
});

export const GeneratedQuestionSchema = z
  .object({
    prompt: z.string().trim().min(10, "Question prompt is too short.").max(1500),
    options: z.array(OptionSchema).length(4, "Exactly 4 options are required."),
    correctOptionId: z.enum(["A", "B", "C", "D"]),
    explanation: z.string().trim().min(5).max(1000),
    difficulty: z.enum(["EASY", "MEDIUM", "HARD"]),
    sourceParagraph: z.string().trim().max(1200).nullable().optional(),
  })
  .superRefine((q, ctx) => {
    const ids = new Set(q.options.map((o) => o.id));
    if (ids.size !== 4) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Options must have distinct IDs A, B, C, and D.",
        path: ["options"],
      });
    }
    const texts = new Set(
      q.options.map((o) => o.text.trim().toLowerCase().replace(/\s+/g, " "))
    );
    if (texts.size !== 4) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "All 4 options must be different from one another.",
        path: ["options"],
      });
    }
    if (!ids.has(q.correctOptionId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "correctOptionId must match one of the 4 option IDs.",
        path: ["correctOptionId"],
      });
    }
  });

export const GeneratedQuestionsBatchSchema = z.object({
  questions: z.array(GeneratedQuestionSchema).min(1).max(10),
});

export type GeneratedQuestion = z.infer<typeof GeneratedQuestionSchema>;

/**
 * Standard JSON Schema passed to Gemini `responseJsonSchema` (and Groq json_schema).
 */
export const GENERATED_QUESTIONS_JSON_SCHEMA = {
  type: "object",
  properties: {
    questions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          prompt: { type: "string" },
          options: {
            type: "array",
            items: {
              type: "object",
              properties: {
                id: { type: "string", enum: ["A", "B", "C", "D"] },
                text: { type: "string" },
              },
              required: ["id", "text"],
              additionalProperties: false,
            },
            minItems: 4,
            maxItems: 4,
          },
          correctOptionId: { type: "string", enum: ["A", "B", "C", "D"] },
          explanation: { type: "string" },
          difficulty: { type: "string", enum: ["EASY", "MEDIUM", "HARD"] },
          sourceParagraph: { type: ["string", "null"] },
        },
        required: [
          "prompt",
          "options",
          "correctOptionId",
          "explanation",
          "difficulty",
        ],
        additionalProperties: false,
      },
    },
  },
  required: ["questions"],
  additionalProperties: false,
} as const;
