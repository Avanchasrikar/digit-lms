# DIGIT LMS — Student Learning and Performance Analytics Platform

**Name:** Srikar Avancha  
**Roll number:** 2311CS010004  
**Live app:** https://digit-lms-sz6e.vercel.app  
**Demo video:** https://drive.google.com/file/d/1_JeHBVd-ykvaMwzHzoiVZ6DeBBrZFsCg/view?usp=sharing

## Test logins

| Role | Email | Password |
|---|---|---|
| Admin | admin@digitlms.demo | `Admin@Digit2026!` |
| Instructor | instructor@digitlms.demo | `Teach@Digit2026!` |
| Student | student@digitlms.demo | `Learn@Digit2026!` |

These are fictional demo accounts. The login page also has one-click demo buttons. No evaluator API key is needed.

## Technology

Next.js (App Router, TypeScript) for the React frontend and Node.js backend, PostgreSQL on Neon with Prisma, Tailwind CSS, private Vercel Blob for PDFs, Google Gemini with Groq as fallback, hosted on Vercel (Singapore).

## Installation

Requires Node.js 20 or later and a PostgreSQL database.

```bash
git clone https://github.com/Avanchasrikar/digit-lms.git
cd digit-lms
npm install
cp .env.example .env.local    # then fill in the values
npm run db:generate
npm run db:push
npm run db:seed
npm run db:seed:demo
npm run dev                   # http://localhost:3000
```

| Variable | Purpose |
|---|---|
| `DATABASE_URL`, `DIRECT_URL` | Pooled and direct PostgreSQL connections |
| `JWT_SECRET`, `JWT_EXPIRES_IN` | Session signing and lifetime |
| `NEXT_PUBLIC_ENABLE_DEMO_LOGIN` | Shows demo login buttons |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Question generation |
| `GROQ_API_KEY`, `GROQ_MODEL` | Fallback (`openai/gpt-oss-120b`) |
| `BLOB_READ_WRITE_TOKEN` | PDF storage |
| `CRON_SECRET` | Protects the grading cron job |

Checks: `npm run typecheck`, `npm run lint`, `npm run test:unit`, `npm run build`.

## Architecture

```
Browser (Admin | Instructor | Student)
        |
Next.js pages and API routes  -- role, ownership and enrolment checks
        |                 |                    |
  PostgreSQL (Prisma)   Vercel Blob (PDFs)   Gemini / Groq (server only)
```

- `src/app/(dashboard)` – pages for each role
- `src/app/api` – backend routes
- `src/lib/guards.ts` – authorisation
- `src/lib/exam.ts` – grading
- `src/lib/analytics.ts` – topic-wise performance
- `src/lib/ai` – AI calls and output validation

## Database design

The full schema is in `prisma/schema.prisma`. The main relationships are:

- A **course** has instructors, enrolled students, topics, materials, questions and assessments.
- A **question** belongs to a topic and is DRAFT, APPROVED or REJECTED.
- An **assessment** links to approved questions.
- An **attempt** is unique per student and assessment, and stores answers, end time and score.

## Business rules

| Rule | Implementation |
|---|---|
| Only enrolled courses | Server-side enrolment checks |
| Timer survives refresh | End time stored in the database; late saves rejected |
| No duplicate submissions | Unique constraint and a status check before grading |
| Hidden answers | Not sent to students until results are released |
| AI approval | AI questions start as drafts; only approved ones enter a test |
| Real statistics | Calculated from attempt and answer records |
| Below 50% | Topic is flagged and its course material recommended |

Unfinished attempts are graded when the test or results list is next opened, with a daily cron job as backup.

## Requirement checklist

- [x] Authentication and role-based access
- [x] Admin management of students, instructors, courses and enrolments
- [x] Learning material management (notes, video links, PDFs up to 4 MB)
- [x] AI questions by topic, difficulty or material
- [x] Instructor review, editing and approval
- [x] Timed MCQ tests with duration and passing marks
- [x] Automatic grading and result release
- [x] Student, instructor and admin dashboards
- [x] Topic-wise analysis and recommendations
- [x] Search, filtering and CSV reports
- [x] Responsive layout

Extras: daily tasks and IST streaks (reading tasks are self-reported), CSV user import, activity log, password reset, question shuffling, mark for review, source paragraph for material-based questions.

## Security

Passwords are hashed with bcrypt. Sessions use a signed JWT in an HttpOnly cookie. Repeated failed logins are throttled. PDFs are private and served only after an access check. Secrets are kept in environment variables.

## Assumptions

- Each question is worth one mark.
- Each student gets one attempt per test.
- Releasing results closes the test and submits any running attempts.
- A question used in a test is locked against editing.

## Known limitations

- Not load tested. It has not been verified with 700 concurrent students.
- Saved tests cannot be edited or deleted.
- Unfinished answers are not graded at the exact expiry moment if nobody opens the app.
- AI debug round, resume guidance, certificates and attendance are not implemented.
- AI generation depends on free-tier limits and may occasionally need a retry.
- AI-generated questions can be wrong, so instructor review is required.
- Unit tests do not cover the full exam flow.

## AI usage declaration

AI tools were used during development: Google Antigravity (Gemini) for planning and code generation, and Anthropic Claude for guidance, debugging, code generation (question studio, assessments, analytics) and drafting this README. The application uses Gemini and Groq at runtime to generate questions.
