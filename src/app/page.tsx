import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/guards";
import { getDashboardPathForRole } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }
  if (user.mustChangePassword) {
    redirect("/change-password");
  }
  redirect(getDashboardPathForRole(user.role));
}
