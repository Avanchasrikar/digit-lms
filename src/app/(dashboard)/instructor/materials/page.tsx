"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  FileText,
  Video,
  StickyNote,
  Plus,
  Trash2,
  ExternalLink,
  AlertTriangle,
  Tag,
} from "lucide-react";
import { Card, Badge } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";

interface TopicItem {
  id: string;
  name: string;
}

interface CourseItem {
  id: string;
  code: string;
  title: string;
  topics: TopicItem[];
  _count: { enrollments: number; materials: number; questions: number };
}

interface MaterialItem {
  id: string;
  title: string;
  type: "PDF" | "NOTES" | "VIDEO_LINK";
  description: string | null;
  url: string | null;
  fileSizeBytes: number | null;
  hasExtractedText: boolean;
  createdAt: string;
  topic: { id: string; name: string } | null;
}

export default function InstructorMaterialsPage() {
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState("");
  const [topics, setTopics] = useState<TopicItem[]>([]);
  const [materials, setMaterials] = useState<MaterialItem[]>([]);
  const [blobConfigured, setBlobConfigured] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // New topic state
  const [newTopic, setNewTopic] = useState("");

  // Upload/add form state
  const [mode, setMode] = useState<"NOTES" | "VIDEO_LINK" | "PDF">("NOTES");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [topicId, setTopicId] = useState("");
  const [textContent, setTextContent] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const loadCourses = useCallback(async () => {
    const res = await fetch("/api/instructor/courses");
    const data = await res.json().catch(() => ({}));
    const list: CourseItem[] = data.courses || [];
    setCourses(list);
    if (list.length > 0 && !selectedCourseId) {
      setSelectedCourseId(list[0].id);
    } else if (list.length === 0) {
      setLoading(false);
    }
  }, [selectedCourseId]);

  const loadCourseMaterials = useCallback(async (courseId: string) => {
    if (!courseId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/instructor/courses/${courseId}/materials`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to load materials.");
      setMaterials(data.materials || []);
      setTopics(data.course?.topics || []);
      setBlobConfigured(Boolean(data.blobConfigured));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load materials.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCourses();
  }, [loadCourses]);

  useEffect(() => {
    if (selectedCourseId) {
      void loadCourseMaterials(selectedCourseId);
    }
  }, [selectedCourseId, loadCourseMaterials]);

  async function handleAddTopic(e: FormEvent) {
    e.preventDefault();
    if (!selectedCourseId || !newTopic.trim()) return;
    setError(null);
    const res = await fetch(`/api/instructor/courses/${selectedCourseId}/topics`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newTopic.trim() }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "Could not create topic.");
      return;
    }
    setNewTopic("");
    await loadCourseMaterials(selectedCourseId);
  }

  async function handleSubmitMaterial(e: FormEvent) {
    e.preventDefault();
    if (!selectedCourseId) return;
    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      let res: Response;
      if (mode === "PDF") {
        if (!pdfFile) throw new Error("Please select a PDF file.");
        if (pdfFile.size > 4 * 1024 * 1024) {
          throw new Error("PDF file must be 4 MB or smaller.");
        }
        const fd = new FormData();
        fd.append("file", pdfFile);
        fd.append("title", title);
        fd.append("description", description);
        if (topicId) fd.append("topicId", topicId);
        res = await fetch(`/api/instructor/courses/${selectedCourseId}/materials`, {
          method: "POST",
          body: fd,
        });
      } else if (mode === "NOTES") {
        res = await fetch(`/api/instructor/courses/${selectedCourseId}/materials`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: "NOTES",
            title,
            description: description || null,
            topicId: topicId || null,
            textContent,
          }),
        });
      } else {
        res = await fetch(`/api/instructor/courses/${selectedCourseId}/materials`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: "VIDEO_LINK",
            title,
            description: description || null,
            topicId: topicId || null,
            url: videoUrl,
          }),
        });
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Upload failed.");

      setTitle("");
      setDescription("");
      setTextContent("");
      setVideoUrl("");
      setPdfFile(null);
      setSuccess(
        mode === "PDF"
          ? data.material?.hasExtractedText
            ? "PDF uploaded to Vercel Blob and text extracted for AI question generation."
            : "PDF uploaded to Vercel Blob (no selectable text found — scanned PDF)."
          : "Material added successfully."
      );
      await loadCourseMaterials(selectedCourseId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add material.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteMaterial(id: string) {
    setError(null);
    const res = await fetch(`/api/instructor/materials/${id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "Failed to delete material.");
      return;
    }
    await loadCourseMaterials(selectedCourseId);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#0F2740]">
            Course Materials
          </h1>
          <p className="text-sm text-slate-600">
            Upload PDFs, structured notes, and video links for your assigned courses.
          </p>
        </div>

        {courses.length > 0 && (
          <select
            value={selectedCourseId}
            onChange={(e) => setSelectedCourseId(e.target.value)}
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
      </div>

      {!blobConfigured && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold">Private Vercel Blob store not connected yet</p>
            <p className="mt-0.5 text-xs">
              Notes and video links work right away. To enable private PDF uploads (max 4 MB),
              create a <strong>Private</strong> Vercel Blob store, connect it to your project, and
              add <code>BLOB_READ_WRITE_TOKEN</code> to your local <code>.env.local</code>.
            </p>
          </div>
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {success}
        </div>
      )}

      {courses.length === 0 && !loading ? (
        <Card className="py-10 text-center text-sm text-slate-500">
          You have no assigned courses yet. Ask an administrator to assign you to a course.
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Left: Upload / Add form + Topics */}
          <div className="space-y-6">
            <Card className="space-y-4">
              <h2 className="font-heading text-lg font-semibold text-[#0F2740]">
                Add Material
              </h2>
              <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-[#F5F8FB] p-1">
                {(["NOTES", "PDF", "VIDEO_LINK"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setMode(t)}
                    className={`rounded-md px-2 py-1.5 text-xs font-medium transition cursor-pointer ${
                      mode === t
                        ? "bg-[#0B6FA4] text-white shadow-xs"
                        : "text-slate-600 hover:bg-white"
                    }`}
                  >
                    {t === "VIDEO_LINK" ? "Video" : t === "PDF" ? "PDF" : "Notes"}
                  </button>
                ))}
              </div>

              <form onSubmit={handleSubmitMaterial} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#0F2740]">Title</label>
                  <input
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Binary Search Lecture Notes"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#29ABE2] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#0F2740]">
                    Topic (optional)
                  </label>
                  <select
                    value={topicId}
                    onChange={(e) => setTopicId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">General course material</option>
                    {topics.map((tp) => (
                      <option key={tp.id} value={tp.id}>
                        {tp.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#0F2740]">
                    Short Description (optional)
                  </label>
                  <input
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#29ABE2] focus:outline-none"
                  />
                </div>

                {mode === "NOTES" && (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#0F2740]">
                      Notes Content
                    </label>
                    <textarea
                      required
                      rows={6}
                      value={textContent}
                      onChange={(e) => setTextContent(e.target.value)}
                      placeholder="Write structured study notes here (used by AI Question Studio in Phase 3)…"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#29ABE2] focus:outline-none"
                    />
                  </div>
                )}

                {mode === "VIDEO_LINK" && (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#0F2740]">
                      Video URL (YouTube, Vimeo, or HTTPS link)
                    </label>
                    <input
                      required
                      type="url"
                      value={videoUrl}
                      onChange={(e) => setVideoUrl(e.target.value)}
                      placeholder="https://www.youtube.com/watch?v=..."
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#29ABE2] focus:outline-none"
                    />
                  </div>
                )}

                {mode === "PDF" && (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#0F2740]">
                      PDF File (max 4 MB, stored privately)
                    </label>
                    <input
                      required
                      type="file"
                      accept=".pdf,application/pdf"
                      onChange={(e) => setPdfFile(e.target.files?.[0] ?? null)}
                      className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm file:mr-3 file:rounded file:border-0 file:bg-[#0B6FA4] file:px-3 file:py-1 file:text-xs file:font-medium file:text-white"
                    />
                  </div>
                )}

                <Button type="submit" disabled={saving} className="w-full">
                  <Plus className="h-4 w-4" />
                  {saving ? "Saving…" : `Add ${mode === "VIDEO_LINK" ? "Video Link" : mode === "PDF" ? "PDF" : "Notes"}`}
                </Button>
              </form>
            </Card>

            <Card className="space-y-3">
              <h3 className="flex items-center gap-2 font-heading text-base font-semibold text-[#0F2740]">
                <Tag className="h-4 w-4 text-[#0B6FA4]" />
                Course Topics
              </h3>
              <form onSubmit={handleAddTopic} className="flex gap-2">
                <input
                  value={newTopic}
                  onChange={(e) => setNewTopic(e.target.value)}
                  placeholder="New topic name…"
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-[#29ABE2] focus:outline-none"
                />
                <Button type="submit" size="sm" variant="outline">
                  Add
                </Button>
              </form>
              <div className="flex flex-wrap gap-1.5">
                {topics.map((tp) => (
                  <Badge key={tp.id} tone="blue">
                    {tp.name}
                  </Badge>
                ))}
                {topics.length === 0 && (
                  <p className="text-xs text-slate-500">No topics yet.</p>
                )}
              </div>
            </Card>
          </div>

          {/* Right: Materials list */}
          <Card className="lg:col-span-2">
            <h2 className="font-heading text-lg font-semibold text-[#0F2740]">
              Uploaded Materials ({materials.length})
            </h2>
            {loading ? (
              <p className="py-10 text-center text-sm text-slate-500">Loading…</p>
            ) : materials.length === 0 ? (
              <p className="mt-4 rounded-lg border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
                No materials added to this course yet. Use the form on the left to upload notes, PDFs, or video links.
              </p>
            ) : (
              <ul className="mt-4 space-y-3">
                {materials.map((m) => (
                  <li
                    key={m.id}
                    className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-[#F5F8FB] p-4 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-[#0B6FA4] shadow-xs">
                        {m.type === "PDF" ? (
                          <FileText className="h-4 w-4" />
                        ) : m.type === "VIDEO_LINK" ? (
                          <Video className="h-4 w-4" />
                        ) : (
                          <StickyNote className="h-4 w-4" />
                        )}
                      </div>
                      <div className="space-y-1">
                        <h3 className="font-heading text-sm font-semibold text-[#0F2740]">
                          {m.title}
                        </h3>
                        {m.description && (
                          <p className="text-xs text-slate-600">{m.description}</p>
                        )}
                        <div className="flex flex-wrap gap-1.5">
                          <Badge tone="neutral">{m.type.replace("_", " ")}</Badge>
                          {m.topic && <Badge tone="blue">{m.topic.name}</Badge>}
                          {m.type !== "VIDEO_LINK" && (
                            <Badge tone={m.hasExtractedText ? "green" : "yellow"}>
                              {m.hasExtractedText ? "AI text ready" : "No text extracted"}
                            </Badge>
                          )}
                          {m.fileSizeBytes && (
                            <span className="text-xs text-slate-500">
                              {(m.fileSizeBytes / 1024).toFixed(0)} KB
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {m.url && (
                        <a
                          href={m.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F2740] hover:border-[#29ABE2]"
                        >
                          Open
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDeleteMaterial(m.id)}
                        className="text-red-600 hover:bg-red-50"
                        aria-label={`Delete ${m.title}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
