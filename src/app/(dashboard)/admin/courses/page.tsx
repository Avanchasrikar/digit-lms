"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Plus, Search, Users, UserCheck, X, Trash2, BookOpen } from "lucide-react";
import { Card, Badge } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";

interface CourseSummary {
  id: string;
  code: string;
  title: string;
  description: string;
  isActive: boolean;
  instructors: Array<{ instructor: { id: string; name: string; email: string } }>;
  _count: { enrollments: number; topics: number; materials: number; assessments: number };
}

interface CourseDetail {
  id: string;
  code: string;
  title: string;
  description: string;
  isActive: boolean;
  instructors: Array<{ instructor: { id: string; name: string; email: string } }>;
  enrollments: Array<{ student: { id: string; name: string; email: string } }>;
  topics: Array<{ id: string; name: string }>;
}

interface SimpleUser {
  id: string;
  name: string;
  email: string;
  role: "STUDENT" | "INSTRUCTOR";
  isActive: boolean;
}

export default function AdminCoursesPage() {
  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [allInstructors, setAllInstructors] = useState<SimpleUser[]>([]);
  const [allStudents, setAllStudents] = useState<SimpleUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Create course modal
  const [showCreate, setShowCreate] = useState(false);
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  // Manage course drawer/modal
  const [selected, setSelected] = useState<CourseDetail | null>(null);
  const [pickInstructor, setPickInstructor] = useState("");
  const [pickStudent, setPickStudent] = useState("");

  const loadCourses = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      const res = await fetch(`/api/admin/courses?${params.toString()}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to load courses.");
      setCourses(data.courses || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load courses.");
    } finally {
      setLoading(false);
    }
  }, [q]);

  const loadPeople = useCallback(async () => {
    const [instRes, stuRes] = await Promise.all([
      fetch("/api/admin/users?role=INSTRUCTOR&status=active"),
      fetch("/api/admin/users?role=STUDENT&status=active"),
    ]);
    const instData = await instRes.json().catch(() => ({}));
    const stuData = await stuRes.json().catch(() => ({}));
    setAllInstructors(instData.users || []);
    setAllStudents(stuData.users || []);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadCourses();
    }, 200);
    return () => clearTimeout(t);
  }, [loadCourses]);

  useEffect(() => {
    void loadPeople();
  }, [loadPeople]);

  async function openCourseDetail(id: string) {
    const res = await fetch(`/api/admin/courses/${id}`);
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.course) {
      setSelected(data.course);
      setPickInstructor("");
      setPickStudent("");
    }
  }

  async function handleCreateCourse(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/courses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, title, description }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not create course.");
      setShowCreate(false);
      setCode("");
      setTitle("");
      setDescription("");
      await loadCourses();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create course.");
    } finally {
      setSaving(false);
    }
  }

  async function handleAssignInstructor() {
    if (!selected || !pickInstructor) return;
    const res = await fetch(`/api/admin/courses/${selected.id}/instructors`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ instructorId: pickInstructor }),
    });
    if (res.ok) {
      await Promise.all([openCourseDetail(selected.id), loadCourses()]);
    }
  }

  async function handleRemoveInstructor(instructorId: string) {
    if (!selected) return;
    await fetch(
      `/api/admin/courses/${selected.id}/instructors?instructorId=${encodeURIComponent(instructorId)}`,
      { method: "DELETE" }
    );
    await Promise.all([openCourseDetail(selected.id), loadCourses()]);
  }

  async function handleEnrollStudent() {
    if (!selected || !pickStudent) return;
    const res = await fetch(`/api/admin/courses/${selected.id}/enrollments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studentId: pickStudent }),
    });
    if (res.ok) {
      await Promise.all([openCourseDetail(selected.id), loadCourses()]);
    }
  }

  async function handleUnenrollStudent(studentId: string) {
    if (!selected) return;
    await fetch(
      `/api/admin/courses/${selected.id}/enrollments?studentId=${encodeURIComponent(studentId)}`,
      { method: "DELETE" }
    );
    await Promise.all([openCourseDetail(selected.id), loadCourses()]);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#0F2740]">
            Courses &amp; Enrolments
          </h1>
          <p className="text-sm text-slate-600">
            Create courses, assign instructors, and enrol students.
          </p>
        </div>
        <Button size="sm" onClick={() => setShowCreate(true)}>
          <Plus className="h-4 w-4" />
          New Course
        </Button>
      </div>

      <Card className="p-4">
        <label className="relative block max-w-md">
          <span className="sr-only">Search courses</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by course code or title…"
            className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-[#29ABE2] focus:outline-none"
          />
        </label>
      </Card>

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <Card className="py-10 text-center text-sm text-slate-500">Loading courses…</Card>
      ) : courses.length === 0 ? (
        <Card className="py-10 text-center text-sm text-slate-500">
          No courses found. Create your first course above.
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {courses.map((c) => (
            <Card key={c.id} interactive className="flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded bg-[#0F2740] px-2 py-0.5 text-xs font-semibold text-white">
                    {c.code}
                  </span>
                  <Badge tone={c.isActive ? "green" : "red"}>
                    {c.isActive ? "Active" : "Inactive"}
                  </Badge>
                </div>
                <h2 className="mt-2.5 font-heading text-lg font-semibold text-[#0F2740]">
                  {c.title}
                </h2>
                <p className="mt-1 line-clamp-2 text-sm text-slate-600">{c.description}</p>
                <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <UserCheck className="h-3.5 w-3.5" />
                    {c.instructors.length} instructor(s)
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" />
                    {c._count.enrollments} student(s)
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <BookOpen className="h-3.5 w-3.5" />
                    {c._count.materials} material(s)
                  </span>
                </div>
              </div>
              <Button variant="outline" size="sm" onClick={() => openCourseDetail(c.id)}>
                Manage Instructors &amp; Enrolments
              </Button>
            </Card>
          ))}
        </div>
      )}

      {/* Create Course Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2740]/50 p-4">
          <Card className="w-full max-w-md space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-lg font-bold text-[#0F2740]">Create Course</h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded p-1 hover:bg-slate-100 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateCourse} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#0F2740]">Course Code</label>
                <input
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="CS-305"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase focus:border-[#29ABE2] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#0F2740]">Course Title</label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Database Systems & Optimization"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#29ABE2] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#0F2740]">Description</label>
                <textarea
                  required
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#29ABE2] focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setShowCreate(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? "Creating…" : "Create Course"}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Manage Course Instructors & Students Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2740]/50 p-4">
          <Card className="max-h-[90vh] w-full max-w-2xl space-y-5 overflow-y-auto">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="rounded bg-[#0F2740] px-2 py-0.5 text-xs font-semibold text-white">
                  {selected.code}
                </span>
                <h2 className="mt-1.5 font-heading text-xl font-bold text-[#0F2740]">
                  {selected.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded p-1 hover:bg-slate-100 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Instructors section */}
            <div className="space-y-3 border-t border-slate-200 pt-4">
              <h3 className="font-heading text-sm font-semibold text-[#0F2740]">
                Assigned Instructors ({selected.instructors.length})
              </h3>
              <div className="flex flex-col gap-2 sm:flex-row">
                <select
                  value={pickInstructor}
                  onChange={(e) => setPickInstructor(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Select instructor to assign…</option>
                  {allInstructors.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.name} ({inst.email})
                    </option>
                  ))}
                </select>
                <Button size="sm" onClick={handleAssignInstructor} disabled={!pickInstructor}>
                  Assign
                </Button>
              </div>
              {selected.instructors.length === 0 ? (
                <p className="text-xs text-slate-500">No instructors assigned yet.</p>
              ) : (
                <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {selected.instructors.map(({ instructor }) => (
                    <li
                      key={instructor.id}
                      className="flex items-center justify-between px-3 py-2 text-sm"
                    >
                      <span>
                        <strong className="text-[#0F2740]">{instructor.name}</strong>{" "}
                        <span className="text-xs text-slate-500">{instructor.email}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveInstructor(instructor.id)}
                        className="rounded p-1 text-red-600 hover:bg-red-50 cursor-pointer"
                        aria-label={`Remove ${instructor.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Students section */}
            <div className="space-y-3 border-t border-slate-200 pt-4">
              <h3 className="font-heading text-sm font-semibold text-[#0F2740]">
                Enrolled Students ({selected.enrollments.length})
              </h3>
              <div className="flex flex-col gap-2 sm:flex-row">
                <select
                  value={pickStudent}
                  onChange={(e) => setPickStudent(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Select student to enrol…</option>
                  {allStudents.map((stu) => (
                    <option key={stu.id} value={stu.id}>
                      {stu.name} ({stu.email})
                    </option>
                  ))}
                </select>
                <Button size="sm" onClick={handleEnrollStudent} disabled={!pickStudent}>
                  Enrol
                </Button>
              </div>
              {selected.enrollments.length === 0 ? (
                <p className="text-xs text-slate-500">No students enrolled yet.</p>
              ) : (
                <ul className="max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
                  {selected.enrollments.map(({ student }) => (
                    <li
                      key={student.id}
                      className="flex items-center justify-between px-3 py-2 text-sm"
                    >
                      <span>
                        <strong className="text-[#0F2740]">{student.name}</strong>{" "}
                        <span className="text-xs text-slate-500">{student.email}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleUnenrollStudent(student.id)}
                        className="rounded p-1 text-red-600 hover:bg-red-50 cursor-pointer"
                        aria-label={`Unenrol ${student.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
