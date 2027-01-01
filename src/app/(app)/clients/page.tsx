import { ClientsView } from "@/components/clients-view";
import { getClientsWithStats } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function ClientsPage() {
  const { clients, dbConfigured } = await getClientsWithStats();
  return <ClientsView initialClients={clients} dbConfigured={dbConfigured} />;
}
