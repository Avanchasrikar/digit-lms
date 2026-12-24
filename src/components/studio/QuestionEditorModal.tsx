"use client";

import { useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";

export interface QuestionOption {
  id: "A" | "B" | "C" | "D";
  text: string;
}

export interface QuestionRecord {
  id: string;
  courseId: string;
  topicId: string;
  materialId: string | null;
  prompt: string;
  options: QuestionOption[];
  correctOptionId: "A" | "B" | "C" | "D";
  explanation: string | null;
  sourceParagraph: string | null;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  source: "MANUAL" | "AI";
  status: "DRAFT" | "APPROVED" | "REJECTED";
  aiProvider: string | null;
  aiModel: string | null;
  reviewNote: string | null;
  createdAt: string;
  topic: { id: string; name: string };
  material: { id: string; title: string; type: string } | null;
  reviewedBy?: { name: string } | null;
  _count?: { assessmentQuestions: number };
}

interface TopicOption {
  id: string;
  name: string;
}

export function QuestionEditorModal({
  courseId,
  topics,
  initial,
  onClose,
  onSaved,
}: {
  courseId: string;
  topics: TopicOption[];
  initial: QuestionRecord | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [topicId, setTopicId] = useState(initial?.topicId ?? topics[0]?.id ?? "");
  const [difficulty, setDifficulty] = useState<"EASY" | "MEDIUM" | "HARD">(
    initial?.difficulty ?? "MEDIUM"
  );
  const [prompt, setPrompt] = useState(initial?.prompt ?? "");
  const [opts, setOpts] = useState<QuestionOption[]>(
    initial?.options ?? [
      { id: "A", text: "" },
      { id: "B", text: "" },
      { id: "C", text: "" },
      { id: "D", text: "" },
    ]
  );
  const [correctOptionId, setCorrectOptionId] = useState<"A" | "B" | "C" | "D">(
    initial?.correctOptionId ?? "A"
  );
  const [explanation, setExplanation] = useState(initial?.explanation ?? "");
  const [sourceParagraph, setSourceParagraph] = useState(
    initial?.sourceParagraph ?? ""
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function updateOption(idx: number, text: string) {
    setOpts((prev) => prev.map((o, i) => (i === idx ? { ...o, text } : o)));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const url = initial
        ? `/api/instructor/questions/${initial.id}`
        : `/api/instructor/courses/${courseId}/questions`;
      const method = initial ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topicId,
          difficulty,
          prompt,
          options: opts,
          correctOptionId,
          explanation: explanation.trim() || null,
          sourceParagraph: sourceParagraph.trim() || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save question.");
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save question.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2740]/55 p-4">
      <Card className="max-h-[92vh] w-full max-w-2xl space-y-4 overflow-y-auto">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-heading text-lg font-bold text-[#0F2740]">
              {initial ? "Edit Question" : "Create Manual Question"}
            </h2>
            {initial && (
              <p className="text-xs text-slate-500">
                Saving edits resets status to DRAFT for review before publishing.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 hover:bg-slate-100 cursor-pointer"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#0F2740]">
                Topic
              </label>
              <select
                required
                value={topicId}
                onChange={(e) => setTopicId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {topics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#0F2740]">
                Difficulty
              </label>
              <select
                value={difficulty}
                onChange={(e) =>
                  setDifficulty(e.target.value as "EASY" | "MEDIUM" | "HARD")
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="EASY">Easy</option>
                <option value="MEDIUM">Medium</option>
                <option value="HARD">Hard</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#0F2740]">
              Question Prompt
            </label>
            <textarea
              required
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#29ABE2] focus:outline-none"
            />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-[#0F2740]">
              4 Distinct Options (select the one correct answer)
            </p>
            {opts.map((opt, idx) => (
              <div key={opt.id} className="flex items-center gap-2">
                <input
                  type="radio"
                  name="correctOptionId"
                  checked={correctOptionId === opt.id}
                  onChange={() => setCorrectOptionId(opt.id)}
                  aria-label={`Mark option ${opt.id} as correct`}
                  className="h-4 w-4 accent-[#0B6FA4] cursor-pointer"
                />
                <span className="w-6 text-xs font-bold text-[#0F2740]">
                  {opt.id}.
                </span>
                <input
                  required
                  value={opt.text}
                  onChange={(e) => updateOption(idx, e.target.value)}
                  placeholder={`Option ${opt.id} text…`}
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-[#29ABE2] focus:outline-none"
                />
              </div>
            ))}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#0F2740]">
              Explanation (optional, shown to students only after results release)
            </label>
            <textarea
              rows={2}
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#29ABE2] focus:outline-none"
            />
          </div>

          {sourceParagraph && (
            <div>
              <label className="mb-1 block text-xs font-medium text-[#0F2740]">
                Source Paragraph
              </label>
              <textarea
                rows={2}
                value={sourceParagraph}
                onChange={(e) => setSourceParagraph(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-[#F5F8FB] px-3 py-2 text-xs focus:border-[#29ABE2] focus:outline-none"
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving…" : initial ? "Save Changes" : "Create Draft"}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
