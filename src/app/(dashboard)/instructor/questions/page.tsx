"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Search, Edit3, Check, XCircle, Trash2 } from "lucide-react";
import { Card, Badge } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import {
  QuestionEditorModal,
  type QuestionRecord,
} from "@/components/studio/QuestionEditorModal";

interface CourseItem {
  id: string;
  code: string;
  title: string;
}

interface TopicItem {
  id: string;
  name: string;
}

export default function InstructorQuestionBankPage() {
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [courseId, setCourseId] = useState("");
  const [topics, setTopics] = useState<TopicItem[]>([]);
  const [questions, setQuestions] = useState<QuestionRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [q, setQ] = useState("");
  const [topicFilter, setTopicFilter] = useState("");
  const [difficultyFilter, setDifficultyFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<QuestionRecord | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadCourses = useCallback(async () => {
    const res = await fetch("/api/instructor/courses");
    const data = await res.json().catch(() => ({}));
    const list: CourseItem[] = data.courses || [];
    setCourses(list);
    if (list.length > 0 && !courseId) {
      setCourseId(list[0].id);
    } else if (list.length === 0) {
      setLoading(false);
    }
  }, [courseId]);

  const loadQuestions = useCallback(async () => {
    if (!courseId) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (topicFilter) params.set("topicId", topicFilter);
      if (difficultyFilter) params.set("difficulty", difficultyFilter);
      if (statusFilter) params.set("status", statusFilter);
      if (sourceFilter) params.set("source", sourceFilter);
      const res = await fetch(
        `/api/instructor/courses/${courseId}/questions?${params.toString()}`
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to load question bank.");
      setQuestions(data.questions || []);
      setTopics(data.topics || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load question bank.");
    } finally {
      setLoading(false);
    }
  }, [courseId, q, topicFilter, difficultyFilter, statusFilter, sourceFilter]);

  useEffect(() => {
    void loadCourses();
  }, [loadCourses]);

  useEffect(() => {
    const t = setTimeout(() => void loadQuestions(), 180);
    return () => clearTimeout(t);
  }, [loadQuestions]);

  async function handleReview(id: string, decision: "APPROVED" | "REJECTED") {
    setError(null);
    const res = await fetch(`/api/instructor/questions/${id}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "Could not update status.");
      return;
    }
    await loadQuestions();
  }

  async function handleDelete(id: string) {
    setError(null);
    const res = await fetch(`/api/instructor/questions/${id}`, { method: "DELETE" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "Could not delete question.");
      return;
    }
    await loadQuestions();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#0F2740]">
            Question Bank
          </h1>
          <p className="text-sm text-slate-600">
            Create manual questions, filter approved/draft items, and manage test readiness.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {courses.length > 0 && (
            <select
              value={courseId}
              onChange={(e) => {
                setCourseId(e.target.value);
                setTopicFilter("");
              }}
              aria-label="Select course"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-[#0F2740]"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.title}
                </option>
              ))}
            </select>
          )}
          <Button
            size="sm"
            disabled={!courseId || topics.length === 0}
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Add Manual Question
          </Button>
        </div>
      </div>

      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="relative lg:col-span-2">
            <span className="sr-only">Search questions</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search question prompt…"
              className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-[#29ABE2] focus:outline-none"
            />
          </label>
          <select
            value={topicFilter}
            onChange={(e) => setTopicFilter(e.target.value)}
            aria-label="Filter by topic"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">All topics</option>
            {topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <select
            value={difficultyFilter}
            onChange={(e) => setDifficultyFilter(e.target.value)}
            aria-label="Filter by difficulty"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">All difficulties</option>
            <option value="EASY">Easy</option>
            <option value="MEDIUM">Medium</option>
            <option value="HARD">Hard</option>
          </select>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
              className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm"
            >
              <option value="">All status</option>
              <option value="DRAFT">Draft</option>
              <option value="APPROVED">Approved</option>
              <option value="REJECTED">Rejected</option>
            </select>
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              aria-label="Filter by source"
              className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm"
            >
              <option value="">All sources</option>
              <option value="AI">AI</option>
              <option value="MANUAL">Manual</option>
            </select>
          </div>
        </div>
      </Card>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {loading ? (
        <Card className="py-10 text-center text-sm text-slate-500">
          Loading questions…
        </Card>
      ) : questions.length === 0 ? (
        <Card className="py-10 text-center text-sm text-slate-500">
          No questions match these filters yet.
        </Card>
      ) : (
        <div className="space-y-3">
          {questions.map((item) => (
            <Card key={item.id} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  <Badge
                    tone={
                      item.status === "APPROVED"
                        ? "green"
                        : item.status === "REJECTED"
                          ? "red"
                          : "yellow"
                    }
                  >
                    {item.status}
                  </Badge>
                  <Badge tone="blue">{item.topic.name}</Badge>
                  <Badge tone="neutral">{item.difficulty}</Badge>
                  <Badge tone="neutral">{item.source}</Badge>
                </div>

                <div className="flex items-center gap-1.5">
                  {item.status !== "APPROVED" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleReview(item.id, "APPROVED")}
                    >
                      <Check className="h-3.5 w-3.5 text-emerald-700" />
                      Approve
                    </Button>
                  )}
                  {item.status !== "REJECTED" && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleReview(item.id, "REJECTED")}
                      className="text-red-600 hover:bg-red-50"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setEditing(item);
                      setModalOpen(true);
                    }}
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => handleDelete(item.id)}
                    className="text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              <p className="text-sm font-medium text-[#0F2740]">{item.prompt}</p>

              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {item.options.map((opt) => (
                  <div
                    key={opt.id}
                    className={`rounded-lg border px-3 py-1.5 text-xs ${
                      opt.id === item.correctOptionId
                        ? "border-emerald-300 bg-emerald-50 font-medium text-emerald-900"
                        : "border-slate-200 bg-[#F5F8FB] text-slate-700"
                    }`}
                  >
                    <span className="font-bold">{opt.id}.</span> {opt.text}
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}

      {modalOpen && courseId && (
        <QuestionEditorModal
          courseId={courseId}
          topics={topics}
          initial={editing}
          onClose={() => setModalOpen(false)}
          onSaved={() => void loadQuestions()}
        />
      )}
    </div>
  );
}
