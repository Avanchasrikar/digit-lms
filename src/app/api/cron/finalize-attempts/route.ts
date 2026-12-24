import { NextResponse } from "next/server";
import { finalizeExpired } from "@/lib/exam";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await finalizeExpired();
  return NextResponse.json({ ok: true });
}
