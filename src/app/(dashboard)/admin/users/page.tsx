"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Search,
  UserPlus,
  Upload,
  KeyRound,
  Copy,
  Check,
  Edit3,
  Power,
  X,
  Download,
  AlertCircle,
} from "lucide-react";
import { Card, Badge } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";

interface UserRow {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "INSTRUCTOR" | "STUDENT";
  isActive: boolean;
  mustChangePassword: boolean;
  lockedUntil: string | null;
  lastLoginAt: string | null;
  _count: { enrollments: number; taughtCourses: number };
}

interface ImportResult {
  totalRows: number;
  importedCount: number;
  errorCount: number;
  createdAccounts: Array<{
    name: string;
    email: string;
    role: string;
    temporaryPassword: string;
  }>;
  errors: Array<{ row: number; email: string; reason: string }>;
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  // Add / Edit modal
  const [showAdd, setShowAdd] = useState(false);
  const [editingUser, setEditingUser] = useState<UserRow | null>(null);
  const [formName, setFormName] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formRole, setFormRole] = useState<"STUDENT" | "INSTRUCTOR">("STUDENT");
  const [formPassword, setFormPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // One-time temp password dialog
  const [tempCreds, setTempCreds] = useState<{ email: string; password: string } | null>(null);
  const [copied, setCopied] = useState(false);

  // CSV Import modal
  const [showImport, setShowImport] = useState(false);
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (roleFilter) params.set("role", roleFilter);
      if (statusFilter) params.set("status", statusFilter);
      const res = await fetch(`/api/admin/users?${params.toString()}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to load users.");
      setUsers(data.users || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load users.");
    } finally {
      setLoading(false);
    }
  }, [q, roleFilter, statusFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadUsers();
    }, 200);
    return () => clearTimeout(t);
  }, [loadUsers]);

  function openAdd() {
    setEditingUser(null);
    setFormName("");
    setFormEmail("");
    setFormRole("STUDENT");
    setFormPassword("");
    setFormError(null);
    setShowAdd(true);
  }

  function openEdit(u: UserRow) {
    if (u.role === "ADMIN") return;
    setEditingUser(u);
    setFormName(u.name);
    setFormEmail(u.email);
    setFormRole(u.role);
    setFormPassword("");
    setFormError(null);
    setShowAdd(true);
  }

  async function handleSaveUser(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFormError(null);
    try {
      const url = editingUser ? `/api/admin/users/${editingUser.id}` : "/api/admin/users";
      const method = editingUser ? "PATCH" : "POST";
      const payload = editingUser
        ? { name: formName, email: formEmail, role: formRole }
        : {
            name: formName,
            email: formEmail,
            role: formRole,
            ...(formPassword.trim() ? { password: formPassword } : {}),
          };

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Save failed.");

      setShowAdd(false);
      if (data.temporaryPassword) {
        setTempCreds({ email: data.user.email, password: data.temporaryPassword });
        setCopied(false);
      }
      await loadUsers();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not save user.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleActive(u: UserRow) {
    const res = await fetch(`/api/admin/users/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !u.isActive }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "Could not update status.");
      return;
    }
    await loadUsers();
  }

  async function handleResetPassword(u: UserRow) {
    const res = await fetch(`/api/admin/users/${u.id}/reset-password`, { method: "POST" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "Password reset failed.");
      return;
    }
    setTempCreds({ email: data.email, password: data.temporaryPassword });
    setCopied(false);
    await loadUsers();
  }

  async function handleImportCsv(e: FormEvent) {
    e.preventDefault();
    if (!csvFile) return;
    setImporting(true);
    setImportError(null);
    setImportResult(null);
    try {
      const fd = new FormData();
      fd.append("file", csvFile);
      const res = await fetch("/api/admin/users/import", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Import failed.");
      setImportResult(data);
      await loadUsers();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Import failed.");
    } finally {
      setImporting(false);
    }
  }

  function downloadSampleCsv() {
    const content = "name,email,role\r\nKiran Patel,kiran.patel@digitlms.demo,STUDENT\r\nNeha Sharma,neha.sharma@digitlms.demo,INSTRUCTOR\r\n";
    const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "digit-lms-users-sample.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function copyTempPassword() {
    if (!tempCreds) return;
    await navigator.clipboard.writeText(tempCreds.password);
    setCopied(true);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#0F2740]">
            Users &amp; CSV Import
          </h1>
          <p className="text-sm text-slate-600">
            Manage students and instructors, reset temporary passwords, or import in bulk.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => { setShowImport(true); setImportResult(null); setImportError(null); }}>
            <Upload className="h-4 w-4" />
            CSV Import
          </Button>
          <Button size="sm" onClick={openAdd}>
            <UserPlus className="h-4 w-4" />
            Add User
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <label className="relative sm:col-span-2">
            <span className="sr-only">Search users</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by name or email…"
              className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-[#29ABE2] focus:outline-none"
            />
          </label>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            aria-label="Filter by role"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#29ABE2] focus:outline-none"
          >
            <option value="">All roles</option>
            <option value="STUDENT">Students</option>
            <option value="INSTRUCTOR">Instructors</option>
            <option value="ADMIN">Admins</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#29ABE2] focus:outline-none"
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
      </Card>

      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <Card className="overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-[#F5F8FB] text-xs font-semibold tracking-wide text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Courses</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                    Loading users…
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                    No matching users found.
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#0F2740]">{u.name}</p>
                      <p className="text-xs text-slate-500">{u.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={u.role === "ADMIN" ? "orange" : u.role === "INSTRUCTOR" ? "blue" : "neutral"}>
                        {u.role}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        <Badge tone={u.isActive ? "green" : "red"}>
                          {u.isActive ? "Active" : "Inactive"}
                        </Badge>
                        {u.mustChangePassword && (
                          <Badge tone="yellow">Temp password</Badge>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {u.role === "STUDENT"
                        ? `${u._count.enrollments} enrolled`
                        : u.role === "INSTRUCTOR"
                          ? `${u._count.taughtCourses} assigned`
                          : "—"}
                    </td>
                    <td className="px-4 py-3">
                      {u.role !== "ADMIN" ? (
                        <div className="flex items-center justify-end gap-1.5">
                          <Button variant="ghost" size="sm" onClick={() => openEdit(u)} title="Edit user">
                            <Edit3 className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleResetPassword(u)}
                            title="Reset temporary password"
                          >
                            <KeyRound className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleToggleActive(u)}
                            title={u.isActive ? "Deactivate user" : "Reactivate user"}
                            className={u.isActive ? "text-red-600 hover:bg-red-50" : "text-emerald-700 hover:bg-emerald-50"}
                          >
                            <Power className="h-4 w-4" />
                          </Button>
                        </div>
                      ) : (
                        <span className="block text-right text-xs text-slate-400">Protected</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Add / Edit User Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2740]/50 p-4">
          <Card className="w-full max-w-md space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-lg font-bold text-[#0F2740]">
                {editingUser ? "Edit User" : "Add Student or Instructor"}
              </h2>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="rounded p-1 hover:bg-slate-100 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {formError && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {formError}
              </p>
            )}
            <form onSubmit={handleSaveUser} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#0F2740]">Full Name</label>
                <input
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#29ABE2] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#0F2740]">Email</label>
                <input
                  required
                  type="email"
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#29ABE2] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#0F2740]">Role</label>
                <select
                  value={formRole}
                  onChange={(e) => setFormRole(e.target.value as "STUDENT" | "INSTRUCTOR")}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#29ABE2] focus:outline-none"
                >
                  <option value="STUDENT">Student</option>
                  <option value="INSTRUCTOR">Instructor</option>
                </select>
              </div>
              {!editingUser && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#0F2740]">
                    Initial Password (optional)
                  </label>
                  <input
                    type="password"
                    value={formPassword}
                    onChange={(e) => setFormPassword(e.target.value)}
                    placeholder="Leave blank to auto-generate a temp password"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#29ABE2] focus:outline-none"
                  />
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setShowAdd(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? "Saving…" : editingUser ? "Save Changes" : "Create User"}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* One-time temporary password modal */}
      {tempCreds && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2740]/50 p-4">
          <Card className="w-full max-w-md space-y-4">
            <h2 className="font-heading text-lg font-bold text-[#0F2740]">
              Temporary Password Generated
            </h2>
            <p className="text-sm text-slate-600">
              Share this one-time password securely with <strong>{tempCreds.email}</strong>.
              They will be required to change it on first login. It will not be shown again.
            </p>
            <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5">
              <code className="break-all font-mono text-sm font-semibold text-[#0F2740]">
                {tempCreds.password}
              </code>
              <Button variant="outline" size="sm" onClick={copyTempPassword}>
                {copied ? <Check className="h-4 w-4 text-emerald-700" /> : <Copy className="h-4 w-4" />}
              </Button>
            </div>
            <div className="flex justify-end">
              <Button onClick={() => setTempCreds(null)}>Done</Button>
            </div>
          </Card>
        </div>
      )}

      {/* CSV Import Modal */}
      {showImport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2740]/50 p-4">
          <Card className="max-h-[90vh] w-full max-w-xl space-y-4 overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-lg font-bold text-[#0F2740]">
                Bulk CSV User Import
              </h2>
              <button
                type="button"
                onClick={() => setShowImport(false)}
                className="rounded p-1 hover:bg-slate-100 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-sm text-slate-600">
              Upload a <code>.csv</code> file with columns <code>name,email,role</code>{" "}
              (role: <code>STUDENT</code> or <code>INSTRUCTOR</code>, max 500 rows).
            </p>
            <Button variant="outline" size="sm" onClick={downloadSampleCsv}>
              <Download className="h-4 w-4" />
              Download Sample CSV
            </Button>

            <form onSubmit={handleImportCsv} className="space-y-3">
              <input
                type="file"
                accept=".csv,text/csv"
                required
                onChange={(e) => setCsvFile(e.target.files?.[0] ?? null)}
                className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm file:mr-3 file:rounded file:border-0 file:bg-[#0B6FA4] file:px-3 file:py-1 file:text-xs file:font-medium file:text-white"
              />
              {importError && (
                <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {importError}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setShowImport(false)}>
                  Close
                </Button>
                <Button type="submit" disabled={!csvFile || importing}>
                  {importing ? "Importing…" : "Upload & Import"}
                </Button>
              </div>
            </form>

            {importResult && (
              <div className="space-y-3 border-t border-slate-200 pt-4 text-sm">
                <div className="flex flex-wrap gap-2">
                  <Badge tone="green">{importResult.importedCount} imported</Badge>
                  <Badge tone={importResult.errorCount > 0 ? "red" : "neutral"}>
                    {importResult.errorCount} row error(s)
                  </Badge>
                </div>

                {importResult.errors.length > 0 && (
                  <div className="rounded-lg border border-red-200 bg-red-50 p-3">
                    <p className="mb-1 text-xs font-semibold text-red-800">Row Errors:</p>
                    <ul className="space-y-1 text-xs text-red-700">
                      {importResult.errors.map((err, idx) => (
                        <li key={idx}>
                          Row {err.row} ({err.email}): {err.reason}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {importResult.createdAccounts.length > 0 && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                    <p className="mb-1 text-xs font-semibold text-amber-900">
                      Generated Temporary Passwords (save now — shown once):
                    </p>
                    <div className="max-h-40 overflow-y-auto">
                      <table className="w-full text-left text-xs">
                        <tbody>
                          {importResult.createdAccounts.map((acc) => (
                            <tr key={acc.email} className="border-t border-amber-200/70">
                              <td className="py-1 pr-2">{acc.email}</td>
                              <td className="py-1 font-mono font-semibold">
                                {acc.temporaryPassword}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
