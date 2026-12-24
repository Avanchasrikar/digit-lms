"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Card, Badge } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";

type Test = {
  id: string; title: string; course: string; minutes: number; opensAt: string; closesAt: string; status: string | null;
  result: null | { score: number; total: number; passed: boolean; review: { prompt: string; yours: string; correct: string; explanation: string | null }[] };
};
type Q = { id: string; prompt: string; options: { id: string; text: string }[]; selected: string | null; marked: boolean };
type Exam = { attemptId: string; title: string; deadline: number; questions: Q[] };

async function api(method: string, body?: object) {
  const res = await fetch("/api/student/assessments", { method, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || "Request failed."), { status: res.status });
  return data;
}

export default function TestsPage() {
  const [tests, setTests] = useState<Test[]>([]);
  const [exam, setExam] = useState<Exam | null>(null);
  const [index, setIndex] = useState(0);
  const [left, setLeft] = useState(0);
  const [status, setStatus] = useState("Saved");
  const [message, setMessage] = useState("");
  const queue = useRef<Promise<void>>(Promise.resolve());
  const unsaved = useRef(new Map<string, object>());
  const submitting = useRef(false);

  const load = useCallback(() => api("GET").then((d) => setTests(d.tests)).catch((e) => setMessage(e.message)), []);
  useEffect(() => { load(); }, [load]);

  async function start(id: string) {
    try {
      const d = await api("POST", { id });
      submitting.current = false;
      unsaved.current.clear();
      setIndex(0);
      setLeft(d.remainingMs);
      setMessage("");
      setExam({ ...d, deadline: Date.now() + d.remainingMs });
    } catch (e) {
      setMessage((e as Error).message);
      load();
    }
  }

  const send = async (questionId: string, body: object) => {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await api("PUT", body);
        if (unsaved.current.get(questionId) === body) unsaved.current.delete(questionId);
        setStatus(unsaved.current.size ? "Saving…" : "Saved");
        return;
      } catch (e) {
        if ((e as { status?: number }).status === 409) break;
        await new Promise((r) => setTimeout(r, 500 + Math.random() * 1500));
      }
    }
    setStatus("Not saved. Check your connection and select the answer again.");
  };

  function update(change: Partial<Q>) {
    if (!exam) return;
    const q = { ...exam.questions[index], ...change };
    setExam({ ...exam, questions: exam.questions.map((x, i) => (i === index ? q : x)) });
    const body = { attemptId: exam.attemptId, questionId: q.id, selected: q.selected, marked: q.marked };
    unsaved.current.set(q.id, body);
    setStatus("Saving…");
    queue.current = queue.current.then(() => send(q.id, body));
  }

  const submit = useCallback(async (attemptId: string) => {
    if (submitting.current) return;
    submitting.current = true;
    await queue.current;
    try {
      for (const body of unsaved.current.values()) await api("PUT", body).catch(() => {});
      await api("PATCH", { attemptId });
      setExam(null);
      setMessage("Test submitted. Results appear after your instructor releases them.");
      load();
    } catch {
      submitting.current = false;
      setStatus("Submit failed. Please try again.");
    }
  }, [load]);

  useEffect(() => {
    if (!exam) return;
    const timer = setInterval(() => {
      const ms = Math.max(0, exam.deadline - Date.now());
      setLeft(ms);
      if (!ms) submit(exam.attemptId);
    }, 1000);
    return () => clearInterval(timer);
  }, [exam, submit]);

  if (exam) {
    const q = exam.questions[index];
    const seconds = Math.ceil(left / 1000);
    return (
      <div className="fixed inset-0 z-50 overflow-y-auto bg-[#F5F8FB] p-4">
        <div className="mx-auto max-w-3xl space-y-4">
          <div className="flex items-center justify-between">
            <h1 className="font-bold">{exam.title}</h1>
            <span className="text-xl font-bold text-[#0B6FA4]">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</span>
          </div>
          <Card className="space-y-3">
            <p className="font-medium">{index + 1}. {q.prompt}</p>
            {q.options.map((o) => (
              <label key={o.id} className="flex gap-3 rounded-lg border p-3">
                <input type="radio" name={q.id} checked={q.selected === o.id} onChange={() => update({ selected: o.id })} />
                {o.text}
              </label>
            ))}
            <label className="flex gap-2 text-sm">
              <input type="checkbox" checked={q.marked} onChange={() => update({ marked: !q.marked })} /> Mark for review
            </label>
          </Card>
          <div className="flex flex-wrap gap-2">
            {exam.questions.map((x, i) => (
              <button key={x.id} onClick={() => setIndex(i)}
                className={`h-10 w-10 rounded-lg border ${x.marked ? "bg-[#F7941D]" : x.selected ? "bg-emerald-200" : "bg-white"} ${i === index ? "ring-2 ring-[#0B6FA4]" : ""}`}>
                {i + 1}
              </button>
            ))}
          </div>
          <p role="status" className="text-sm">{status}</p>
          <div className="flex justify-between">
            <Button variant="outline" disabled={!index} onClick={() => setIndex(index - 1)}>Previous</Button>
            <Button variant="outline" disabled={index === exam.questions.length - 1} onClick={() => setIndex(index + 1)}>Next</Button>
            <Button onClick={() => window.confirm(`Submit? ${exam.questions.filter((x) => !x.selected).length} unanswered.`) && submit(exam.attemptId)}>Submit</Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-[#0F2740]">Tests & Results</h1>
      {message && <p role="status" className="rounded-lg bg-sky-50 p-3 text-sm">{message}</p>}
      {!tests.length && <Card>No published tests yet.</Card>}
      {tests.map((t) => {
        const open = Date.now() >= Date.parse(t.opensAt) && Date.now() < Date.parse(t.closesAt);
        const done = t.status && t.status !== "IN_PROGRESS";
        return (
          <Card key={t.id} className="space-y-2">
            <h2 className="font-semibold">{t.title}</h2>
            <p className="text-sm">{t.course} · {t.minutes} min · closes {new Date(t.closesAt).toLocaleString()}</p>
            {done ? (
              !t.result && <Badge tone="yellow">Submitted, awaiting results</Badge>
            ) : open ? (
              <Button size="sm" onClick={() => start(t.id)}>{t.status ? "Resume" : "Start test"}</Button>
            ) : (
              <Badge>{Date.now() < Date.parse(t.opensAt) ? "Not open yet" : "Closed"}</Badge>
            )}
            {t.result && (
              <details>
                <summary className="cursor-pointer font-medium">
                  Score {t.result.score}/{t.result.total} · {t.result.passed ? "Passed" : "Failed"}
                </summary>
                {t.result.review.map((r, i) => (
                  <div key={i} className="mt-3 text-sm">
                    <p className="font-medium">{r.prompt}</p>
                    <p>Your answer: {r.yours}</p>
                    <p className="text-emerald-700">Correct: {r.correct}</p>
                    <p className="text-slate-600">{r.explanation}</p>
                  </div>
                ))}
              </details>
            )}
          </Card>
        );
      })}
    </div>
  );
}
