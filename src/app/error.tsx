"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[app error]", error);
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F5F8FB] p-4">
      <Card className="w-full max-w-md space-y-4 text-center">
        <h1 className="font-heading text-xl font-bold text-[#0F2740]">
          Something went wrong
        </h1>
        <p className="text-sm text-slate-600">
          An unexpected error occurred while loading this page. Your saved data is safe.
        </p>
        <div className="flex justify-center gap-3">
          <Button onClick={reset}>Try again</Button>
          <Button variant="outline" onClick={() => (window.location.href = "/")}>
            Go home
          </Button>
        </div>
      </Card>
    </div>
  );
}
