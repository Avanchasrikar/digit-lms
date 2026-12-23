import { NextResponse } from "next/server";
import { SESSION_COOKIE_NAME } from "@/lib/auth";
import { getSessionUser } from "@/lib/guards";
import { logAudit, getClientIp } from "@/lib/audit";

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (user) {
    await logAudit({
      actorId: user.id,
      action: "LOGOUT",
      entityType: "USER",
      entityId: user.id,
      ipAddress: getClientIp(request),
    });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}
