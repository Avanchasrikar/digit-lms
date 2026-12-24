"use client";

import { useCallback, useEffect, useState } from "react";
import { Card, Badge } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";

const IDS = ["A", "B", "C", "D"] as const;
const LEVELS = ["EASY", "MEDIUM", "HARD"] as const;
type Level = (typeof LEVELS)[number];
type OptionId = (typeof IDS)[number];
type Named = { id: string; name: string };
type Question = {
  id: string;
  topicId: string;
  prompt: string;
  options: { id: OptionId; text: string }[];
  correctOptionId: OptionId;
  explanation: string | null;
  sourceParagraph: string | null;
  difficulty: Level;
  status: "DRAFT" | "APPROVED" | "REJECTED";
  source: "AI" | "MANUAL";
  topic: Named;
};
type Draft = Pick<Question, "topicId" | "prompt" | "options" | "correctOptionId" | "difficulty"> & {
  id?: string;
  explanation: string;
};

const field = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";
const tone = { DRAFT: "yellow", APPROVED: "green", REJECTED: "red" } as const;

async function api(url: string, method = "GET", body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Request failed. Please try again.");
  return data;
}

export default function AiStudioPage() {
  const [courses, setCourses] = useState<{ id: string; code: string; title: string }[]>([]);
  const [courseId, setCourseId] = useState("");
  const [topics, setTopics] = useState<Named[]>([]);
  const [materials, setMaterials] = useState<{ id: string; title: string }[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [settings, setSettings] = useState({
    topicId: "",
    materialId: "",
    difficulty: "MEDIUM" as Level,
    count: 3,
    focusNotes: "",
  });
  const [filter, setFilter] = useState({ status: "", difficulty: "", q: "" });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const fail = (err: unknown) =>
    setMessage({ ok: false, text: err instanceof Error ? err.message : "Something went wrong." });

  useEffect(() => {
    api("/api/instructor/courses")
      .then((d) => {
        setCourses(d.courses);
        setCourseId(d.courses[0]?.id ?? "");
      })
      .catch(fail);
  }, []);

  const load = useCallback(async () => {
    if (!courseId) return;
    const d = await api(`/api/instructor/courses/${courseId}/questions?${new URLSearchParams(filter)}`);
    setQuestions(d.questions);
    setTopics(d.topics);
    setMaterials(d.materials);
  }, [courseId, filter]);

  useEffect(() => {
    load().catch(fail);
  }, [load]);

  async function run(action: () => Promise<unknown>, done: string) {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      await load();
      setMessage({ ok: true, text: done });
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  const generate = () =>
    run(
      () =>
        api(`/api/instructor/courses/${courseId}/questions/generate`, "POST", {
          ...settings,
          materialId: settings.materialId || null,
        }),
      "Draft questions created. Review them before approving."
    );

  const save = () =>
    run(async () => {
      const { id, ...body } = draft!;
      if (id) await api(`/api/instructor/questions/${id}`, "PATCH", body);
      else await api(`/api/instructor/courses/${courseId}/questions`, "POST", body);
      setDraft(null);
    }, "Saved as draft. Approve it when ready.");

  const newDraft = (): Draft => ({
    topicId: settings.topicId || topics[0]?.id || "",
    prompt: "",
    options: IDS.map((id) => ({ id, text: "" })),
    correctOptionId: "A",
    difficulty: "MEDIUM",
    explanation: "",
  });

  const topicOptions = topics.map((t) => (
    <option key={t.id} value={t.id}>{t.name}</option>
  ));
  const levelOptions = LEVELS.map((l) => <option key={l}>{l}</option>);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-[#0F2740]">AI Question Studio</h1>
      {message && (
        <p role="status" className={`rounded-lg p-3 text-sm ${message.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>
          {message.text}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <Card className="h-fit space-y-3">
          <select aria-label="Course" className={field} value={courseId}
            onChange={(e) => {
              setCourseId(e.target.value);
              setSettings({ ...settings, topicId: "", materialId: "" });
              setDraft(null);
            }}>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>{c.code} · {c.title}</option>
            ))}
          </select>
          <select aria-label="Topic" className={field} value={settings.topicId}
            onChange={(e) => setSettings({ ...settings, topicId: e.target.value })}>
            <option value="">Select a topic</option>
            {topicOptions}
          </select>
          <select aria-label="Material" className={field} value={settings.materialId}
            onChange={(e) => setSettings({ ...settings, materialId: e.target.value })}>
            <option value="">No material (topic only)</option>
            {materials.map((m) => (
              <option key={m.id} value={m.id}>{m.title}</option>
            ))}
          </select>
          <select aria-label="Difficulty" className={field} value={settings.difficulty}
            onChange={(e) => setSettings({ ...settings, difficulty: e.target.value as Level })}>
            {levelOptions}
          </select>
          <label className="block text-sm">
            Number of questions (1-8)
            <input type="number" min={1} max={8} className={field} value={settings.count}
              onChange={(e) => setSettings({ ...settings, count: Number(e.target.value) })} />
          </label>
          <textarea aria-label="Focus notes" placeholder="Focus notes (optional)" maxLength={400} className={field}
            value={settings.focusNotes} onChange={(e) => setSettings({ ...settings, focusNotes: e.target.value })} />
          <Button className="w-full" disabled={busy || !settings.topicId} onClick={generate}>
            {busy ? "Working…" : "Generate with AI"}
          </Button>
          <Button variant="outline" className="w-full" disabled={busy || !topics.length} onClick={() => setDraft(newDraft())}>
            Add manually
          </Button>
        </Card>

        <div className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-3">
            <input aria-label="Search questions" placeholder="Search questions" className={field}
              value={filter.q} onChange={(e) => setFilter({ ...filter, q: e.target.value })} />
            <select aria-label="Status filter" className={field} value={filter.status}
              onChange={(e) => setFilter({ ...filter, status: e.target.value })}>
              <option value="">All statuses</option>
              <option>DRAFT</option><option>APPROVED</option><option>REJECTED</option>
            </select>
            <select aria-label="Difficulty filter" className={field} value={filter.difficulty}
              onChange={(e) => setFilter({ ...filter, difficulty: e.target.value })}>
              <option value="">All difficulties</option>
              {levelOptions}
            </select>
          </div>

          <Button size="sm" variant="outline" disabled={busy || !courseId}
            onClick={() =>
              window.confirm("Permanently delete all draft and rejected questions in this course? Approved questions are kept.") &&
              run(() => api(`/api/instructor/courses/${courseId}/questions`, "DELETE"), "Draft and rejected questions cleared.")
            }>
            Clear drafts and rejected
          </Button>

          {draft && (
            <Card className="space-y-2">
              <h2 className="font-semibold">{draft.id ? "Edit question" : "New question"}</h2>
              <select aria-label="Question topic" className={field} value={draft.topicId}
                onChange={(e) => setDraft({ ...draft, topicId: e.target.value })}>
                {topicOptions}
              </select>
              <textarea aria-label="Question" placeholder="Question" className={field} value={draft.prompt}
                onChange={(e) => setDraft({ ...draft, prompt: e.target.value })} />
              {draft.options.map((o) => (
                <div key={o.id} className="flex items-center gap-2">
                  <input type="radio" name="correct" aria-label={`${o.id} is correct`} checked={draft.correctOptionId === o.id}
                    onChange={() => setDraft({ ...draft, correctOptionId: o.id })} />
                  <input aria-label={`Option ${o.id}`} placeholder={`Option ${o.id}`} className={field} value={o.text}
                    onChange={(e) => setDraft({ ...draft, options: draft.options.map((x) => (x.id === o.id ? { ...x, text: e.target.value } : x)) })} />
                </div>
              ))}
              <select aria-label="Question difficulty" className={field} value={draft.difficulty}
                onChange={(e) => setDraft({ ...draft, difficulty: e.target.value as Level })}>
                {levelOptions}
              </select>
              <textarea aria-label="Explanation" placeholder="Explanation" className={field} value={draft.explanation}
                onChange={(e) => setDraft({ ...draft, explanation: e.target.value })} />
              <div className="flex gap-2">
                <Button size="sm" disabled={busy} onClick={save}>Save</Button>
                <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>Cancel</Button>
              </div>
            </Card>
          )}

          {!questions.length && <Card>No questions found. Generate or add one.</Card>}

          {questions.map((q) => (
            <Card key={q.id} className="space-y-2">
              <div className="flex flex-wrap gap-2">
                <Badge tone={tone[q.status]}>{q.status}</Badge>
                <Badge tone="blue">{q.difficulty}</Badge>
                <Badge>{q.topic.name}</Badge>
                <Badge>{q.source}</Badge>
              </div>
              <p className="font-medium">{q.prompt}</p>
              <ul className="text-sm">
                {q.options.map((o) => (
                  <li key={o.id} className={o.id === q.correctOptionId ? "font-semibold text-emerald-700" : ""}>
                    {o.id}. {o.text} {o.id === q.correctOptionId && "✓"}
                  </li>
                ))}
              </ul>
              {q.explanation && <p className="text-sm text-slate-600">{q.explanation}</p>}
              {q.sourceParagraph && (
                <blockquote className="border-l-4 border-[#F7941D] pl-3 text-sm text-slate-600">
                  Source: {q.sourceParagraph}
                </blockquote>
              )}
              <div className="flex flex-wrap gap-2">
                {(["APPROVED", "REJECTED"] as const).map((decision) => (
                  <Button key={decision} size="sm" variant={decision === "APPROVED" ? "primary" : "outline"}
                    disabled={busy || q.status === decision}
                    onClick={() => run(() => api(`/api/instructor/questions/${q.id}/review`, "POST", { decision }), `Question ${decision.toLowerCase()}.`)}>
                    {decision === "APPROVED" ? "Approve" : "Reject"}
                  </Button>
                ))}
                <Button size="sm" variant="outline" disabled={busy}
                  onClick={() => { setDraft({ ...q, explanation: q.explanation ?? "" }); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                  Edit
                </Button>
                <Button size="sm" variant="ghost" disabled={busy}
                  onClick={() => run(() => api(`/api/instructor/questions/${q.id}/regenerate`, "POST"), "New draft generated.")}>
                  Regenerate
                </Button>
                <Button size="sm" variant="ghost" className="text-red-700" disabled={busy}
                  onClick={() =>
                    window.confirm("Permanently delete this question?") &&
                    run(() => api(`/api/instructor/questions/${q.id}`, "DELETE"), "Question deleted.")
                  }>
                  Delete
                </Button>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
