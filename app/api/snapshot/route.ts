import { handle, json } from "@/lib/api";
import { loadData, snapshot, trend } from "@/lib/analytics";
export const dynamic = "force-dynamic";

export const GET = handle(async (req) => {
  const asOf = new URL(req.url).searchParams.get("asOf") || "latest";
  const d = await loadData();
  return json({ ...snapshot(d, asOf), trend: trend(d, asOf) });
});
