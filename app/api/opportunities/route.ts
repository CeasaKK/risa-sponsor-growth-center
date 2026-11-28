import { handle, json, fail, body, int, newId } from "@/lib/api";
import { q, logActivity } from "@/lib/db";
export const dynamic = "force-dynamic";

export const POST = handle(async (req) => {
  const b = await body(req);
  const brand = (await q("SELECT * FROM brands WHERE brand_id=$1", [b.brand_id]))[0];
  if (!brand) return fail("Unknown brand_id");
  const camp = (await q("SELECT * FROM campaigns WHERE sponsor_campaign_id=$1", [b.sponsor_campaign_id]))[0];
  if (!camp) return fail("Unknown sponsor_campaign_id");
  const id = newId("O");
  await q(`INSERT INTO opportunities (opportunity_id, opportunity_name, brand_id, primary_contact_id, sponsor_campaign_id, support_type, created_at, source)
           VALUES ($1,$2,$3,$4,$5,$6,now(),'app')`,
    [id, b.opportunity_name || `${brand.brand_name} festival partnership`, brand.brand_id, b.primary_contact_id ?? null, camp.sponsor_campaign_id, b.support_type === "in_kind" ? "in_kind" : "cash"]);
  await q(`INSERT INTO opportunity_history (history_id, opportunity_id, stage, proposed_value_inr, confirmed_value_inr, owner_id, effective_at, source, note)
           VALUES ($1,$2,'prospecting',$3,0,$4,now(),'app',$5)`, [newId("OH"), id, int(b.proposed_value_inr), b.owner_id ?? null, b.note ?? null]);
  await logActivity("user", "create_opportunity", brand.brand_name, { id, ...b });
  return json({ opportunity_id: id }, 201);
});
