import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import {
  buildClientsCsv,
  buildJobsCsv,
  buildPaymentsCsv,
} from "@/lib/csv";
import { getTodayIsoDate } from "@/lib/dates";
import { getClientsWithStats, getJobsWithBalances } from "@/lib/queries";

const datasetSchema = z.enum(["jobs", "payments", "clients"]).default("jobs");

export async function GET(request: NextRequest): Promise<Response> {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rawDataset = request.nextUrl.searchParams.get("dataset") ?? undefined;
  const parsed = datasetSchema.safeParse(rawDataset);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid dataset. Use jobs, payments, or clients." },
      { status: 400 },
    );
  }

  const dataset = parsed.data;
  const todayIso = getTodayIsoDate();

  let csv = "";
  if (dataset === "clients") {
    const { clients } = await getClientsWithStats();
    csv = buildClientsCsv(clients);
  } else {
    const { jobs } = await getJobsWithBalances();
    csv = dataset === "payments" ? buildPaymentsCsv(jobs) : buildJobsCsv(jobs);
  }

  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="ap-fin-${dataset}-${todayIso}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
