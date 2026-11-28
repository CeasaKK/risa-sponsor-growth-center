import { handle, json, fail, body, int } from "@/lib/api";
import { q, logActivity } from "@/lib/db";
export const dynamic = "force-dynamic";

const STATUS = ["planned", "active", "paused", "stopped", "completed"];

export const PATCH = handle(async (req, ctx) => {
  const { id } = await ctx.params;
  const b = await body(req);
  const cur = (await q("SELECT * FROM campaigns WHERE sponsor_campaign_id=$1", [id]))[0];
  if (!cur) return fail("Campaign not found", 404);
  if (b.status && !STATUS.includes(b.status)) return fail(`status must be one of ${STATUS.join(", ")}`);
  const next = {
    campaign_name: b.campaign_name ?? cur.campaign_name, status: b.status ?? cur.status,
    budget_inr: "budget_inr" in b ? int(b.budget_inr) : cur.budget_inr, spent_inr: "spent_inr" in b ? int(b.spent_inr) : cur.spent_inr,
    owner_id: b.owner_id ?? cur.owner_id, objective: b.objective ?? cur.objective, notes: b.notes ?? cur.notes, channel: b.channel ?? cur.channel,
  };
  await q(`UPDATE campaigns SET campaign_name=$2, status=$3, budget_inr=$4, spent_inr=$5, owner_id=$6, objective=$7, notes=$8, channel=$9, updated_at=now() WHERE sponsor_campaign_id=$1`,
    [id, next.campaign_name, next.status, next.budget_inr, next.spent_inr, next.owner_id, next.objective, next.notes, next.channel]);
  const changed = Object.fromEntries(Object.entries(next).filter(([k, v]) => String(v ?? "") !== String(cur[k] ?? "")).map(([k, v]) => [k, { from: cur[k], to: v }]));
  await logActivity("user", "update_campaign", cur.campaign_name, changed);
  return json({ ok: true, changed });
});
