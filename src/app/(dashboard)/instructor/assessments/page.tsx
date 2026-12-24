"use client";

import { useCallback, useEffect, useState } from "react";
import { Card, Badge } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";

type Course = {
  id: string;
  title: string;
  questions: { id: string; prompt: string; difficulty: string; topic: { name: string } }[];
  assessments: {
    id: string; title: string; isPublished: boolean; resultsReleasedAt: string | null; totalMarks: number;
    attempts: { id: string; status: string; score: number | null; totalMarks: number | null; passed: boolean | null; student: { name: string } }[];
  }[];
};

const field = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";
const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

export default function AssessmentsPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [courseId, setCourseId] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ title: "", durationMinutes: 10, passingMarks: 1, opensAt: "", closesAt: "" });

  const load = useCallback(async () => {
    const res = await fetch("/api/instructor/assessments");
    const data = await res.json();
    if (!res.ok) return setMessage(data.error);
    setCourses(data.courses);
    setCourseId((c) => c || data.courses[0]?.id || "");
  }, []);

  useEffect(() => {
    load();
    setForm((f) => ({ ...f, opensAt: local(new Date()), closesAt: local(new Date(Date.now() + 86400000)) }));
  }, [load]);

  async function send(method: string, body: object, done: string) {
    setBusy(true);
    const res = await fetch("/api/instructor/assessments", { method, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    setMessage(res.ok ? done : data.error || "Request failed.");
    await load();
    setBusy(false);
    return res.ok;
  }

  async function create() {
    if (!form.opensAt || !form.closesAt) return setMessage("Set both times.");
    const ok = await send("POST", {
      ...form, courseId, questionIds: picked,
      opensAt: new Date(form.opensAt).toISOString(), closesAt: new Date(form.closesAt).toISOString(),
    }, "Test saved. Publish it when ready.");
    if (ok) setPicked([]);
  }

  const course = courses.find((c) => c.id === courseId);
  const input = (label: string, key: keyof typeof form, type: string) => (
    <label className="block text-sm">
      {label}
      <input type={type} className={field} value={form[key]}
        onChange={(e) => setForm({ ...form, [key]: type === "number" ? Number(e.target.value) : e.target.value })} />
    </label>
  );

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-[#0F2740]">Assessments</h1>
      {message && <p role="status" className="rounded-lg bg-sky-50 p-3 text-sm">{message}</p>}
      <Card className="space-y-3">
        <select aria-label="Course" className={field} value={courseId}
          onChange={(e) => { setCourseId(e.target.value); setPicked([]); }}>
          {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
        </select>
        <div className="grid gap-3 sm:grid-cols-2">
          {input("Title", "title", "text")}
          {input("Duration (minutes)", "durationMinutes", "number")}
          {input("Passing marks (1 mark per question)", "passingMarks", "number")}
          {input("Opens", "opensAt", "datetime-local")}
          {input("Closes", "closesAt", "datetime-local")}
        </div>
        <p className="text-sm font-medium">Approved questions ({picked.length} selected)</p>
        <div className="max-h-64 space-y-1 overflow-y-auto">
          {course?.questions.map((q) => (
            <label key={q.id} className="flex gap-2 text-sm">
              <input type="checkbox" checked={picked.includes(q.id)}
                onChange={() => setPicked(picked.includes(q.id) ? picked.filter((i) => i !== q.id) : [...picked, q.id])} />
              <span>{q.prompt} <Badge tone="blue">{q.difficulty}</Badge> <Badge>{q.topic.name}</Badge></span>
            </label>
          ))}
          {!course?.questions.length && <p className="text-sm">Approve questions in the AI Question Studio first.</p>}
        </div>
        <Button disabled={busy} onClick={create}>Save test</Button>
      </Card>
      {course?.assessments.map((a) => (
        <Card key={a.id} className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-semibold">{a.title}</h2>
            <Badge tone={a.isPublished ? "green" : "yellow"}>{a.isPublished ? "Published" : "Draft"}</Badge>
            {a.resultsReleasedAt && <Badge tone="blue">Results released</Badge>}
          </div>
          {a.attempts.map((t) => (
            <p key={t.id} className="text-sm">
              {t.student.name}: {t.status === "IN_PROGRESS" ? "in progress" : `${t.score}/${t.totalMarks} (${t.passed ? "pass" : "fail"})`}
            </p>
          ))}
          {!a.isPublished && (
            <Button size="sm" disabled={busy} onClick={() => send("PATCH", { id: a.id, action: "publish" }, "Published.")}>Publish</Button>
          )}
          {a.isPublished && !a.resultsReleasedAt && (
            <Button size="sm" variant="accent" disabled={busy}
              onClick={() => window.confirm("This closes the test now and submits running attempts. Continue?") && send("PATCH", { id: a.id, action: "release" }, "Results released.")}>
              Close and release results
            </Button>
          )}
        </Card>
      ))}
    </div>
  );
}
