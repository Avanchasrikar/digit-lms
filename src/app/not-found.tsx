import Link from "next/link";
import { Card } from "@/components/ui/Card";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F5F8FB] p-4">
      <Card className="w-full max-w-md space-y-4 text-center">
        <p className="font-heading text-4xl font-bold text-[#29ABE2]">404</p>
        <h1 className="font-heading text-xl font-bold text-[#0F2740]">
          Page not found
        </h1>
        <p className="text-sm text-slate-600">
          The page you are looking for does not exist or may belong to an upcoming phase.
        </p>
        <Link
          href="/"
          className="inline-flex items-center justify-center rounded-lg bg-[#0B6FA4] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#095B87]"
        >
          Back to portal
        </Link>
      </Card>
    </div>
  );
}
