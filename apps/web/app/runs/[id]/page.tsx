import { api } from "@/lib/api";
import { RunDetailClient } from "./run-detail-client";

export default async function RunDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const run = await api.run(id);
  return <RunDetailClient initialRun={run} />;
}
