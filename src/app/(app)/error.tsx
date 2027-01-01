"use client";

import { AlertTriangle } from "lucide-react";

interface AppErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function AppError({ error, reset }: AppErrorProps) {
  return (
    <div className="p-4 lg:p-6">
      <div className="mx-auto max-w-lg rounded-2xl border border-border bg-background p-6 text-center">
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-negative/10 text-negative">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <h1 className="mt-3 text-[16px] font-semibold text-foreground">
          Something went wrong
        </h1>
        <p className="mt-1 text-[13px] text-muted">
          {error.message || "Unable to load this page right now."}
        </p>
        <button
          type="button"
          onClick={reset}
          className="mt-5 inline-flex h-9 items-center justify-center rounded-lg bg-primary px-4 text-[13px] font-medium text-primary-foreground hover:opacity-90"
        >
          Try again
        </button>
      </div>
    </div>
  );
}
