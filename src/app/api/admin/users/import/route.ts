import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiRole } from "@/lib/guards";
import { hashPassword } from "@/lib/auth";
import { parseCsv } from "@/lib/csv";
import { generateTempPassword } from "@/lib/password-gen";
import { csvUserRowSchema } from "@/lib/validation/admin";
import { logAudit, getClientIp } from "@/lib/audit";

const MAX_IMPORT_ROWS = 500;
const MAX_CSV_BYTES = 2 * 1024 * 1024; // 2 MB

export async function POST(request: Request) {
  const { user: admin, error } = await requireApiRole(["ADMIN"]);
  if (error || !admin) return error;

  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Upload a CSV file under field 'file'." }, { status: 400 });
  }
  if (file.size === 0 || file.size > MAX_CSV_BYTES) {
    return NextResponse.json(
      { error: "CSV file must be between 1 byte and 2 MB." },
      { status: 400 }
    );
  }
  if (!file.name.toLowerCase().endsWith(".csv")) {
    return NextResponse.json({ error: "Only .csv files are accepted." }, { status: 400 });
  }

  const text = await file.text();
  const rows = parseCsv(text);
  if (rows.length < 2) {
    return NextResponse.json(
      { error: "CSV must include a header row (name,email,role) and at least one data row." },
      { status: 400 }
    );
  }

  const header = rows[0].map((h) => h.toLowerCase());
  const nameIdx = header.indexOf("name");
  const emailIdx = header.indexOf("email");
  const roleIdx = header.indexOf("role");
  if (nameIdx === -1 || emailIdx === -1 || roleIdx === -1) {
    return NextResponse.json(
      { error: "CSV header must contain columns: name, email, role." },
      { status: 400 }
    );
  }

  const dataRows = rows.slice(1);
  if (dataRows.length > MAX_IMPORT_ROWS) {
    return NextResponse.json(
      { error: `Maximum ${MAX_IMPORT_ROWS} rows per CSV import.` },
      { status: 400 }
    );
  }

  const rowErrors: Array<{ row: number; email: string; reason: string }> = [];
  const createdAccounts: Array<{ name: string; email: string; role: string; temporaryPassword: string }> = [];
  const seenEmails = new Set<string>();

  const existingUsers = await prisma.user.findMany({
    select: { email: true },
  });
  const existingEmailSet = new Set(existingUsers.map((u) => u.email.toLowerCase()));

  for (let i = 0; i < dataRows.length; i++) {
    const rowNumber = i + 2; // 1-indexed including header
    const cols = dataRows[i];
    const candidate = {
      name: cols[nameIdx] ?? "",
      email: cols[emailIdx] ?? "",
      role: cols[roleIdx] ?? "",
    };

    const parsed = csvUserRowSchema.safeParse(candidate);
    if (!parsed.success) {
      rowErrors.push({
        row: rowNumber,
        email: candidate.email || "(blank)",
        reason: parsed.error.issues[0]?.message || "Invalid row data.",
      });
      continue;
    }

    if (seenEmails.has(parsed.data.email)) {
      rowErrors.push({
        row: rowNumber,
        email: parsed.data.email,
        reason: "Duplicate email inside CSV file.",
      });
      continue;
    }
    if (existingEmailSet.has(parsed.data.email)) {
      rowErrors.push({
        row: rowNumber,
        email: parsed.data.email,
        reason: "Email already exists in database.",
      });
      continue;
    }

    seenEmails.add(parsed.data.email);
    const tempPassword = generateTempPassword(12);
    const passwordHash = await hashPassword(tempPassword);

    try {
      await prisma.user.create({
        data: {
          name: parsed.data.name,
          email: parsed.data.email,
          role: parsed.data.role,
          passwordHash,
          isActive: true,
          mustChangePassword: true,
        },
      });
      existingEmailSet.add(parsed.data.email);
      createdAccounts.push({
        name: parsed.data.name,
        email: parsed.data.email,
        role: parsed.data.role,
        temporaryPassword: tempPassword,
      });
    } catch {
      rowErrors.push({
        row: rowNumber,
        email: parsed.data.email,
        reason: "Database rejected this row.",
      });
    }
  }

  await logAudit({
    actorId: admin.id,
    action: "CSV_USERS_IMPORTED",
    entityType: "USER",
    metadata: {
      totalRows: dataRows.length,
      imported: createdAccounts.length,
      errors: rowErrors.length,
    },
    ipAddress: getClientIp(request),
  });

  return NextResponse.json({
    totalRows: dataRows.length,
    importedCount: createdAccounts.length,
    errorCount: rowErrors.length,
    createdAccounts,
    errors: rowErrors,
  });
}
