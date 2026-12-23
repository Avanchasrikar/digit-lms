# DIGIT innovations — LMS & AI Assessment Platform

A secure, role-based Learning Management System and AI-assisted Assessment Platform built for **DIGIT innovations** with Next.js (App Router, TypeScript), PostgreSQL on Neon, Prisma ORM, Tailwind CSS, Gemini API (`gemini-3.8-flash`) with Groq fallback, and Vercel.

> **Current status**: **Phase 1 Complete** (Foundation, Auth, Roles, Design System, Seed Data, First Deployment Prep). Phases 2–7 will be implemented sequentially after review.

---

## Languages & Technologies Used

| Layer | Languages / Tools |
| --- | --- |
| **Application Language** | **TypeScript** (frontend React components + backend Node.js API routes & Edge middleware) |
| **Frontend Markup & Styling** | **HTML5 (JSX/TSX)**, **CSS3**, **Tailwind CSS v4** (`Inter` & `Poppins` fonts) |
| **Backend & Auth** | **Node.js**, Next.js App Router Route Handlers, **JWT** (`jose`, HS256 in `HttpOnly`, `Secure`, `SameSite=Lax` cookie), **bcrypt** (`bcryptjs`, cost 12), **Zod** validation |
| **Database & Schema** | **SQL (PostgreSQL on Neon)** with **Prisma ORM** (`prisma/schema.prisma`) |
| **AI Services (Phase 3+)** | `@google/genai` (**Gemini API**, default `gemini-3.8-flash`) with `groq-sdk` fallback (JSON structured output + Zod validation) |
| **Storage (Phase 2+)** | Vercel Blob object storage adapter (never writes uploads to the Vercel filesystem) |
| **Load Testing (Phase 7)** | **JavaScript** (`k6` script for login, start, save, submit) |
| **Config & Tooling** | JSON, ESLint, `tsx`, Git, Vercel |

---

## How to Use

### 1. Prerequisites
- **Node.js 20+** and **npm**
- A **PostgreSQL** database on **Neon** (free tier works for dev/demo) — copy both the **pooled** connection string (`-pooler`) and the **direct** connection string.

### 2. Local Setup
```bash
# Install dependencies
npm install

# Copy example environment file and add your real keys locally
cp .env.example .env.local
```

Generate a strong `JWT_SECRET` locally:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Update `.env.local` with:
- `DATABASE_URL` (Neon pooled URL with `?sslmode=require&pgbouncer=true`)
- `DIRECT_URL` (Neon direct URL with `?sslmode=require`)
- `JWT_SECRET` (minimum 32 random characters)
- `NEXT_PUBLIC_ENABLE_DEMO_LOGIN="true"` (set to `"false"` to hide quick demo buttons)

### 3. Push Database Schema & Seed Demo Data
The `npm run db:*` scripts and `prisma/seed.ts` automatically load `.env.local`:
```bash
npm run db:generate
npm run db:push
npm run db:seed
```

### 4. Run the Application
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000). You will be redirected to `/login`.

### 5. How to Use Each Portal (Phase 1)
- **Login Screen**: Sign in with email & password (toggle password visibility with the eye icon), or click **Student**, **Instructor**, or **Admin** under *Quick Demo Access* when demo login is enabled.
- **Admin Portal (`/admin`)**: View real PostgreSQL counts for active students, instructors, courses, enrolments, and the recent audit activity log.
- **Instructor Portal (`/instructor`)**: View only the courses assigned to your account along with topic, student, question, and assessment counts.
- **Student Portal (`/student`)**: View enrolled courses, topics, current IST streak, upcoming published tests, and the color+text mastery legend (`Needs Practice`, `Developing`, `Mastered`).
- **Change Password (`/change-password`)**: Update your password anytime; users with a temporary reset password are automatically routed here until changed.

---

## Seeded Test Logins (Fictional Demo Data)

| Role | Email | Password |
| --- | --- | --- |
| **Admin** | `admin@digitlms.demo` | `Admin@Digit2026!` |
| **Instructor** | `instructor@digitlms.demo` | `Teach@Digit2026!` |
| **Instructor 2** | `priya.verma@digitlms.demo` | `Teach@Digit2026!` |
| **Student** | `student@digitlms.demo` | `Learn@Digit2026!` |
| **Student 2** | `ananya.rao@digitlms.demo` | `Learn@Digit2026!` |

> Disable quick demo login buttons in real production by setting `NEXT_PUBLIC_ENABLE_DEMO_LOGIN=false` in Vercel environment variables.

---

## Verification & Quality Scripts
```bash
npx prisma validate   # Validate database schema
npm run typecheck     # TypeScript strict type checking
npm run lint          # ESLint check
npm run test:unit     # Unit tests (bcrypt, JWT, expiry, throttling, validation)
npm run build         # Prisma generate + production Next.js build
```

---

## Architecture Overview
- **`src/middleware.ts`**: Edge guard validating JWT signature/expiry, enforcing role-scoped URLs, and redirecting temporary-password users to `/change-password`.
- **`src/lib/guards.ts`**: Server-side DB check verifying `isActive === true`, role, course ownership, and enrollment on every request.
- **`src/lib/auth.ts`**: Password hashing (`bcryptjs`), HS256 JWT (`jose`), cookie flags (`HttpOnly`, `Secure`, `SameSite=Lax`), and DB-backed account lockout (5 failures → 15-minute lock).
- **`prisma/schema.prisma`**: Full relational model prepared for all 7 phases (users, courses, topics, materials, questions, assessments, attempts, single-upsert answers, IST streaks, daily tasks, debug rounds, encrypted resume analyses, certificates, badges, audit logs).

---

## First Deployment Checklist (Vercel `sin1` + Neon)
1. Confirm `.env.local` is not tracked (`git status` and `git ls-files | grep .env` should show only `.env.example`).
2. Create a **private** repository on GitHub and push `main`.
3. Import the private repository into **Vercel**. Serverless functions are configured to deploy to Singapore (`sin1`) via `vercel.json`.
4. Add environment variables from `.env.example` in Vercel Project Settings (`DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `NEXT_PUBLIC_ENABLE_DEMO_LOGIN`).
5. Deploy and verify `GET /api/health` returns `{"status":"ok","database":"connected"}`.

---

## Known Limitations (as of Phase 1)
- Phases 2–7 UI routes (admin CRUD/CSV, materials upload, AI Question Studio, exam engine, analytics, unique features, and k6 load test) are scaffolded in the database schema and sidebar navigation badges (`P2`–`P6`) and will be implemented in subsequent approved phases.
- Live database testing requires adding your Neon `DATABASE_URL` and `DIRECT_URL` in `.env.local`.

## AI Usage Declaration
This project was scaffolded and implemented with AI coding assistance (plan, schema, code generation, and unit tests). All generated code is reviewed and tested locally before phase sign-off.
