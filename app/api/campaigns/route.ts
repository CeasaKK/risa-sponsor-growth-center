import { handle, json, fail, body, int, newId } from "@/lib/api";
import { q, logActivity } from "@/lib/db";
export const dynamic = "force-dynamic";

export const POST = handle(async (req) => {
  const b = await body(req);
  if (!b.campaign_name?.trim()) return fail("campaign_name is required");
  if (!["email", "linkedin", "introduction", "web_inbound", "event", "other"].includes(b.channel)) return fail("channel must be email, linkedin, introduction, web_inbound, event or other");
  const id = newId("SC");
  await q(`INSERT INTO campaigns (sponsor_campaign_id, campaign_name, channel, objective, audience, owner_id, planned_start_at, planned_end_at, created_at, status, budget_inr, spent_inr, source, notes)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,now(),$9,$10,$11,'app',$12)`,
    [id, b.campaign_name.trim(), b.channel, b.objective ?? null, b.audience ?? null, b.owner_id ?? null,
     b.planned_start ? `${b.planned_start}T09:00:00+05:30` : null, b.planned_end ? `${b.planned_end}T18:00:00+05:30` : null,
     b.status ?? "planned", int(b.budget_inr), int(b.spent_inr) ?? 0, b.notes ?? null]);
  await logActivity("user", "create_campaign", b.campaign_name, { id, ...b });
  return json({ sponsor_campaign_id: id }, 201);
});
