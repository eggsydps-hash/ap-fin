import { ClientsView } from "@/components/clients-view";
import { getClientsWithStats, getWorkspaceSettings } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function ClientsPage() {
  const [{ clients, dbConfigured }, workspaceSettings] = await Promise.all([
    getClientsWithStats(),
    getWorkspaceSettings(),
  ]);
  return (
    <ClientsView
      initialClients={clients}
      dbConfigured={dbConfigured}
      baseCurrency={workspaceSettings.baseCurrency}
    />
  );
}
