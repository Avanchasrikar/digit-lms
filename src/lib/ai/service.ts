import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import Groq from "groq-sdk";
import type { z } from "zod";
import {
  GENERATED_QUESTIONS_JSON_SCHEMA,
  GeneratedQuestionsBatchSchema,
  type GeneratedQuestion,
} from "@/lib/ai/schemas";

export class AiServiceError extends Error {
  code:
    | "NO_PROVIDER_CONFIGURED"
    | "RATE_LIMITED"
    | "INVALID_API_KEY"
    | "SERVICE_UNAVAILABLE"
    | "TIMEOUT"
    | "INVALID_OUTPUT"
    | "PROVIDER_ERROR";
  status: number;

  constructor(
    code: AiServiceError["code"],
    message: string,
    status = 502
  ) {
    super(message);
    this.name = "AiServiceError";
    this.code = code;
    this.status = status;
  }
}

export interface AiJsonResult<T> {
  data: T;
  provider: "gemini" | "groq";
  model: string;
}

const DEFAULT_GEMINI_MODEL = "gemini-3.8-flash";
const DEFAULT_GROQ_MODEL = "openai/gpt-oss-120b";
const REQUEST_TIMEOUT_MS = 15_000;

/**
 * Ignores blank values and untouched .env.example placeholder strings.
 */
export function isRealApiKey(value: string | undefined): boolean {
  if (!value) return false;
  const v = value.trim();
  if (v.length < 10) return false;
  if (/^(replace[-_ ]with|your[-_ ]|changeme|example|placeholder)/i.test(v)) {
    return false;
  }
  return true;
}

export function getAiConfigStatus() {
  return {
    geminiConfigured: isRealApiKey(process.env.GEMINI_API_KEY),
    geminiModel: process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL,
    groqConfigured: isRealApiKey(process.env.GROQ_API_KEY),
    groqModel: process.env.GROQ_MODEL || DEFAULT_GROQ_MODEL,
  };
}

function classifyProviderError(err: unknown): AiServiceError { console.warn("[ai] provider error:", err instanceof Error ? err.message : err);
  const msg = err instanceof Error ? err.message : String(err);
  const status = (err as { status?: number; code?: number })?.status;

  if (status === 429 || /rate.?limit|quota|resource.?exhausted|429/i.test(msg)) {
    return new AiServiceError(
      "RATE_LIMITED",
      "AI service rate limit reached. Please wait a moment and try again.",
      429
    );
  }
  if (status === 503 || /unavailable|overloaded|high demand/i.test(msg)) {
    return new AiServiceError(
      "SERVICE_UNAVAILABLE",
      "The AI model is temporarily experiencing high demand. Please retry in a few seconds.",
      503
    );
  }
  if (
    status === 401 ||
    status === 403 ||
    /api.?key|permission.?denied|unauthenticated/i.test(msg)
  ) {
    return new AiServiceError(
      "INVALID_API_KEY",
      "AI provider rejected the configured API key. Check your server environment variables.",
      502
    );
  }
  if (/abort|timeout|timed out/i.test(msg)) {
    return new AiServiceError(
      "TIMEOUT",
      "AI generation timed out. Try requesting fewer questions or try again.",
      504
    );
  }
  return new AiServiceError(
    "PROVIDER_ERROR",
    "AI provider returned an error while generating content.",
    502
  );
}

async function withTimeout<T>(promise: Promise<T>, ms = REQUEST_TIMEOUT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("AI request timed out")), ms);
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function retryTransient<T>(
  fn: () => Promise<T>,
  retries = 0
): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const classified =
        err instanceof AiServiceError ? err : classifyProviderError(err);
      const isTransient =
        classified.code === "SERVICE_UNAVAILABLE" ||
        classified.code === "TIMEOUT";
      if (!isTransient || attempt === retries) {
        throw classified;
      }
      // Small jittered backoff before retrying transient 503/timeout
      const delayMs = 800 * (attempt + 1) + Math.floor(Math.random() * 400);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  throw lastErr;
}

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("```")) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
  }
  return trimmed;
}

/**
 * Single AI entry point for the whole platform.
 * Tries Gemini (@google/genai) first; falls back to Groq ONLY if a real GROQ_API_KEY is configured.
 * Strictly validates output JSON against the provided Zod schema before returning.
 */
export async function generateStructuredJson<T>(params: {
  systemInstruction: string;
  userPrompt: string;
  jsonSchema: Record<string, unknown>;
  zodSchema: z.ZodType<T>;
}): Promise<AiJsonResult<T>> {
  const { geminiConfigured, geminiModel, groqConfigured, groqModel } =
    getAiConfigStatus();

  if (!geminiConfigured && !groqConfigured) {
    throw new AiServiceError(
      "NO_PROVIDER_CONFIGURED",
      "No AI provider is configured. Set GEMINI_API_KEY in .env.local and Vercel environment variables.",
      503
    );
  }

  let lastError: AiServiceError | null = null;

  // Primary provider: Gemini (@google/genai)
  if (geminiConfigured) {
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const rawText = await retryTransient(async () => {
        const response = await withTimeout(
          ai.models.generateContent({
            model: geminiModel,
            contents: params.userPrompt,
            config: {
              systemInstruction: params.systemInstruction,
              responseMimeType: "application/json",
              responseJsonSchema: params.jsonSchema,
              // Gemini 3.8 Flash supports LOW, MEDIUM, HIGH (NOT MINIMAL)
              thinkingConfig: geminiModel.includes("3.8")
                ? { thinkingLevel: ThinkingLevel.LOW }
                : undefined,
              temperature: 0.4,
            },
          })
        );
        if (!response.text) {
          throw new AiServiceError(
            "INVALID_OUTPUT",
            "Gemini returned an empty response.",
            502
          );
        }
        return response.text;
      });

      const parsedJson = JSON.parse(extractJsonText(rawText));
      const validated = params.zodSchema.safeParse(parsedJson);
      if (!validated.success) {
        console.warn("[ai/gemini] Schema validation failed:", validated.error.issues);
        throw new AiServiceError(
          "INVALID_OUTPUT",
          "AI output did not match the required format (4 unique options, 1 correct answer).",
          502
        );
      }
      return { data: validated.data, provider: "gemini", model: geminiModel };
    } catch (err) {
      lastError =
        err instanceof AiServiceError ? err : classifyProviderError(err);
      console.warn(
        `[ai] Gemini failed (${lastError.code})${groqConfigured ? " — falling back to Groq." : "."}`
      );
    }
  }

  // Optional fallback provider: Groq (only used if a real GROQ_API_KEY is present)
  if (groqConfigured) {
    try {
      const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
      const completion = await withTimeout(
        groq.chat.completions.create({
          model: groqModel,
          temperature: 0.4,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content: `${params.systemInstruction}\nReturn strictly valid JSON matching this schema:\n${JSON.stringify(params.jsonSchema)}`,
            },
            { role: "user", content: params.userPrompt },
          ],
        })
      );

      const content = completion.choices[0]?.message?.content;
      if (!content) {
        throw new AiServiceError(
          "INVALID_OUTPUT",
          "Groq returned an empty response.",
          502
        );
      }

      const parsedJson = JSON.parse(extractJsonText(content));
      const validated = params.zodSchema.safeParse(parsedJson);
      if (!validated.success) {
        console.warn("[ai/groq] Schema validation failed:", validated.error.issues);
        throw new AiServiceError(
          "INVALID_OUTPUT",
          "Fallback AI output did not match the required format.",
          502
        );
      }
      return { data: validated.data, provider: "groq", model: groqModel };
    } catch (err) {
      lastError =
        err instanceof AiServiceError ? err : classifyProviderError(err);
    }
  }

  throw (
    lastError ??
    new AiServiceError("PROVIDER_ERROR", "AI generation failed.", 502)
  );
}

/**
 * Generates validated draft MCQs by topic, difficulty, or grounded course material.
 */
export async function generateMcqQuestions(params: {
  courseTitle: string;
  topicName: string;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  count: number;
  materialTitle?: string | null;
  materialExcerpt?: string | null;
  focusNotes?: string | null;
  avoidPrompt?: string | null;
}): Promise<AiJsonResult<{ questions: GeneratedQuestion[] }>> {
  const isMaterialGrounded = Boolean(
    params.materialExcerpt && params.materialExcerpt.trim().length >= 30
  );

  // Trim material excerpt safely so prompts remain fast and bounded
  const excerpt = isMaterialGrounded
    ? params.materialExcerpt!.trim().slice(0, 14_000)
    : null;

  const systemInstruction = [
    "You are an expert university assessment author for DIGIT innovations LMS.",
    "Generate high-quality, unambiguous single-choice multiple-choice questions (MCQs).",
    "Strict rules:",
    "1. Every question MUST have exactly 4 options with IDs 'A', 'B', 'C', 'D'.",
    "2. All 4 option texts MUST be clearly different from one another (no duplicates or near-duplicates).",
    "3. Exactly ONE option ID must be set as correctOptionId.",
    "4. Provide a concise, accurate explanation for why the correct option is right.",
    "5. Set difficulty exactly to the requested value (EASY, MEDIUM, or HARD).",
    isMaterialGrounded
      ? "6. Ground EVERY question strictly in the provided course material excerpt. Do NOT invent facts outside the excerpt. Copy the exact supporting sentence or short paragraph from the excerpt into sourceParagraph."
      : "6. Set sourceParagraph to null since no course material excerpt was supplied.",
  ].join("\n");

  const userPrompt = [
    `Course: ${params.courseTitle}`,
    `Topic: ${params.topicName}`,
    `Difficulty: ${params.difficulty}`,
    `Number of questions to generate: ${params.count}`,
    params.focusNotes ? `Instructor focus guidance: ${params.focusNotes}` : "",
    params.avoidPrompt
      ? `Generate a DIFFERENT question from this previous version:\n"${params.avoidPrompt}"`
      : "",
    excerpt
      ? `Source Material (${params.materialTitle || "Course Material"}):\n---\n${excerpt}\n---`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const result = await generateStructuredJson({
    systemInstruction,
    userPrompt,
    jsonSchema: GENERATED_QUESTIONS_JSON_SCHEMA as unknown as Record<string, unknown>,
    zodSchema: GeneratedQuestionsBatchSchema,
  });

  // Enforce requested difficulty and trim to requested count
  const normalized = result.data.questions
    .slice(0, params.count)
    .map((q) => ({
      ...q,
      difficulty: params.difficulty,
      sourceParagraph: isMaterialGrounded ? (q.sourceParagraph ?? null) : null,
    }));

  return {
    data: { questions: normalized },
    provider: result.provider,
    model: result.model,
  };
}
