import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Info } from "lucide-react";
import { cn } from "@/lib/utils";

interface DashboardCardProps {
  icon: ReactNode;
  title: string;
  subtitle?: string;
  tooltip?: string;
  headerRight?: ReactNode;
  children: ReactNode;
  footerLeft?: string;
  footerHref?: string;
  footerLabel?: string;
  className?: string;
}

export function DashboardCard({
  icon,
  title,
  subtitle,
  tooltip,
  headerRight,
  children,
  footerLeft,
  footerHref,
  footerLabel = "See details",
  className,
}: DashboardCardProps) {
  return (
    <section
      className={cn(
        "flex flex-col overflow-hidden rounded-2xl border border-border bg-background",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3 border-b border-border/60 px-5 py-3.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="text-muted">{icon}</span>
          <h2 className="truncate text-[13px] font-semibold text-foreground">
            {title}
          </h2>
          {tooltip ? (
            <span title={tooltip} className="text-muted/80">
              <Info className="h-3.5 w-3.5" />
            </span>
          ) : null}
          {subtitle ? (
            <span className="hidden truncate text-[12px] text-muted sm:inline">
              · {subtitle}
            </span>
          ) : null}
        </div>
        {headerRight ? <div className="shrink-0">{headerRight}</div> : null}
      </div>

      <div className="flex-1 p-5">{children}</div>

      {footerLeft || footerHref ? (
        <div className="flex items-center justify-between border-t border-border/60 bg-surface-muted px-5 py-2.5 text-[12px] text-muted">
          <span>{footerLeft ?? ""}</span>
          {footerHref ? (
            <Link
              href={footerHref}
              className="inline-flex items-center gap-1 font-medium text-foreground hover:underline"
            >
              {footerLabel}
              <ArrowRight className="h-3 w-3" />
            </Link>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
