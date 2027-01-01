import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getUnpaidCount, getWorkspaceSettings } from "@/lib/queries";
import { AppShell } from "@/components/app-shell";

interface AppLayoutProps {
  children: ReactNode;
}

export default async function AppLayout({ children }: AppLayoutProps) {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  const [unpaidCount, workspaceSettings] = await Promise.all([
    getUnpaidCount(),
    getWorkspaceSettings(),
  ]);

  return (
    <AppShell
      unpaidCount={unpaidCount}
      workspaceName={workspaceSettings.workspaceName}
    >
      {children}
    </AppShell>
  );
}
