import { handle, json, fail, body, newId } from "@/lib/api";
import { q, logActivity } from "@/lib/db";
export const dynamic = "force-dynamic";

const STATUSES = ["unreviewed", "engaged", "qualified", "unqualified", "dormant"];

export const POST = handle(async (req) => {
  const b = await body(req);
  if (!STATUSES.includes(b.qualification_status)) return fail(`qualification_status must be one of ${STATUSES.join(", ")}`);
  const brand = (await q("SELECT * FROM brands WHERE brand_id=$1", [b.brand_id]))[0];
  if (!brand) return fail("Unknown brand_id");
  const prev = (await q("SELECT * FROM qualification_history WHERE brand_id=$1 ORDER BY effective_at DESC LIMIT 1", [b.brand_id]))[0];
  const hid = newId("BQ");
  await q(`INSERT INTO qualification_history (history_id, brand_id, qualification_status, reason, sponsor_campaign_id, effective_at, source)
           VALUES ($1,$2,$3,$4,$5,now(),'app')`, [hid, brand.brand_id, b.qualification_status, b.reason ?? "Updated in Growth Center", b.sponsor_campaign_id ?? prev?.sponsor_campaign_id ?? null]);
  await logActivity("user", "qualification_version", brand.brand_name, { from: prev?.qualification_status, to: b.qualification_status, reason: b.reason });
  return json({ history_id: hid }, 201);
});
