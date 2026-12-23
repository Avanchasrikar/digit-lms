"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Lock, Mail, ArrowRight, ShieldCheck } from "lucide-react";
import { BrandLogo } from "@/components/layout/BrandLogo";
import { Button } from "@/components/ui/Button";

const DEMO_LOGIN_ENABLED = process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN === "true";

type DemoRole = "STUDENT" | "INSTRUCTOR" | "ADMIN";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState<DemoRole | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Sign in failed. Please check your credentials.");
        return;
      }
      router.push(data.redirectTo || "/");
      router.refresh();
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleDemoLogin(role: DemoRole) {
    setError(null);
    setDemoLoading(role);
    try {
      const res = await fetch("/api/auth/demo-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Demo sign in failed.");
        return;
      }
      router.push(data.redirectTo || "/");
      router.refresh();
    } catch {
      setError("Network error while signing in to demo account.");
    } finally {
      setDemoLoading(null);
    }
  }

  return (
    <div className="flex min-h-screen w-full bg-[#F5F8FB]">
      {/* Left 55% visual panel (hidden on mobile per design spec) */}
      <section className="relative hidden lg:flex lg:w-[55%] flex-col justify-between overflow-hidden bg-[#0F2740] p-12 text-white">
        <img
          src="/login-bg.jpg"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div
          className="absolute inset-0 bg-gradient-to-br from-[#0F2740]/92 via-[#0F2740]/78 to-[#0B6FA4]/55"
          aria-hidden="true"
        />

        <div className="relative z-10 flex items-center gap-2.5">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#29ABE2] font-heading text-base font-bold text-[#0F2740]">
            D
          </span>
          <span className="font-heading text-lg font-semibold tracking-wide">
            DIGIT innovations
          </span>
        </div>

        <div className="relative z-10 max-w-xl space-y-5">
          <span className="inline-flex items-center gap-2 rounded-full bg-[#F7941D] px-3.5 py-1 text-xs font-semibold text-[#0F2740]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Secure Learning &amp; AI Assessment Platform
          </span>
          <h1 className="font-heading text-4xl font-bold leading-tight text-white">
            Learn deeper. Assess fairly. Grow with measurable mastery.
          </h1>
          <p className="text-base leading-relaxed text-sky-100/90">
            One unified workspace for timed online exams, AI-assisted question authoring,
            real-time analytics, IST learning streaks, and skill readiness.
          </p>
        </div>

        <div className="relative z-10 grid max-w-lg grid-cols-3 gap-4 border-t border-white/15 pt-6 text-sm">
          <div>
            <p className="font-heading text-xl font-bold text-[#29ABE2]">700+</p>
            <p className="text-xs text-sky-100/80">Concurrent exam ready</p>
          </div>
          <div>
            <p className="font-heading text-xl font-bold text-[#29ABE2]">AI-First</p>
            <p className="text-xs text-sky-100/80">Instructor-reviewed drafts</p>
          </div>
          <div>
            <p className="font-heading text-xl font-bold text-[#F7941D]">IST</p>
            <p className="text-xs text-sky-100/80">Streaks &amp; daily tasks</p>
          </div>
        </div>
      </section>

      {/* Right 45% white login panel (100% width on mobile with logo + form only) */}
      <main className="flex w-full items-center justify-center bg-white px-5 py-10 sm:px-8 lg:w-[45%]">
        <div className="w-full max-w-md space-y-7 animate-fade-in">
          <div className="flex flex-col items-start gap-4">
            <BrandLogo height={48} />
            <div>
              <h2 className="font-heading text-2xl font-bold text-[#0F2740]">
                Sign in to your portal
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Use your institutional email and password to continue.
              </p>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="email"
                className="mb-1.5 block text-sm font-medium text-[#0F2740]"
              >
                Email address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@digitlms.demo"
                  className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-4 pl-10 text-sm text-[#0F2740] placeholder:text-slate-400 focus:border-[#29ABE2] focus:outline-none focus:ring-2 focus:ring-[#29ABE2]/25"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-1.5 block text-sm font-medium text-[#0F2740]"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-11 pl-10 text-sm text-[#0F2740] placeholder:text-slate-400 focus:border-[#29ABE2] focus:outline-none focus:ring-2 focus:ring-[#29ABE2]/25"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#0F2740] cursor-pointer"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              size="lg"
              disabled={loading || demoLoading !== null}
              className="w-full"
            >
              {loading ? "Signing in…" : "Sign in"}
              {!loading && <ArrowRight className="h-4 w-4" />}
            </Button>
          </form>

          {DEMO_LOGIN_ENABLED && (
            <div className="space-y-3 border-t border-slate-200 pt-5">
              <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                Quick Demo Access
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {(["STUDENT", "INSTRUCTOR", "ADMIN"] as DemoRole[]).map((role) => (
                  <Button
                    key={role}
                    variant="outline"
                    size="sm"
                    disabled={loading || demoLoading !== null}
                    onClick={() => handleDemoLogin(role)}
                    className="w-full"
                  >
                    {demoLoading === role
                      ? "Loading…"
                      : role.charAt(0) + role.slice(1).toLowerCase()}
                  </Button>
                ))}
              </div>
              <p className="text-[11px] text-slate-500">
                Uses seeded demo accounts via server-side auth. Disable by setting{" "}
                <code className="rounded bg-slate-100 px-1 py-0.5">
                  NEXT_PUBLIC_ENABLE_DEMO_LOGIN=false
                </code>
                .
              </p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
