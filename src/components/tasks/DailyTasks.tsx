"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Card, Badge } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";

type Task = {
  id: string; title: string; description: string; taskType: string; targetUrl: string; completed: boolean;
  question: null | { prompt: string; options: { id: string; text: string }[] };
};
type Data = { current: number; best: number; days: { date: string; done: boolean }[]; tasks: Task[] };

export function DailyTasks() {
  const [data, setData] = useState<Data | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/student/tasks");
    if (res.ok) setData(await res.json());
    else setError("Could not load today’s tasks.");
  }, []);
  useEffect(() => { load(); }, [load]);

  async function complete(id: string) {
    setBusy(true);
    setError("");
    const res = await fetch("/api/student/tasks", { method: "POST", body: JSON.stringify({ id, answer: answers[id] }) });
    const body = await res.json().catch(() => ({}));
    if (res.ok) {
      setNotes((n) => ({ ...n, [id]: body.feedback }));
      await load();
    } else setError(body.error || "Could not save. Please try again.");
    setBusy(false);
  }

  if (!data) return <Card>{error || "Loading today’s tasks…"}</Card>;

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card className="space-y-3 lg:col-span-2">
        <h2 className="font-heading font-bold text-[#0F2740]">Today’s tasks</h2>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        {!data.tasks.length && <p className="text-sm">No tasks yet. They appear once your courses have materials or released results.</p>}
        {data.tasks.map((t) => (
          <div key={t.id} className="space-y-2 rounded-lg border p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-medium">{t.title}</p>
              <Badge tone={t.completed ? "green" : "yellow"}>{t.completed ? "Done" : "To do"}</Badge>
            </div>
            <p className="text-slate-600">{t.description}</p>
            {!t.completed && t.question && (
              <fieldset className="space-y-1">
                <legend className="font-medium">{t.question.prompt}</legend>
                {t.question.options.map((o) => (
                  <label key={o.id} className="flex gap-2">
                    <input type="radio" name={t.id} checked={answers[t.id] === o.id}
                      onChange={() => setAnswers({ ...answers, [t.id]: o.id })} />
                    {o.text}
                  </label>
                ))}
              </fieldset>
            )}
            {t.taskType === "READ" && <Link className="text-[#0B6FA4] underline" href={t.targetUrl}>Open material</Link>}
            {notes[t.id] && <p role="status">{notes[t.id]}</p>}
            {!t.completed && (
              <div>
                <Button size="sm" disabled={busy || (t.taskType === "PRACTICE" && !answers[t.id])} onClick={() => complete(t.id)}>
                  {t.taskType === "PRACTICE" ? "Check answer" : "Mark as read"}
                </Button>
              </div>
            )}
          </div>
        ))}
      </Card>
      <Card className="h-fit space-y-3">
        <p className="font-heading text-3xl font-bold text-[#F7941D]">{data.current} day streak</p>
        <p className="text-sm text-slate-600">Best: {data.best}. Complete at least one task a day.</p>
        <div className="grid grid-cols-7 gap-1" role="img" aria-label={`${data.days.filter((d) => d.done).length} active days in the last 28`}>
          {data.days.map((d) => (
            <div key={d.date} title={d.date} className={`aspect-square rounded ${d.done ? "bg-[#F7941D]" : "bg-slate-200"}`} />
          ))}
        </div>
        <p className="text-xs text-slate-500">Last 28 days (IST)</p>
      </Card>
    </div>
  );
}
