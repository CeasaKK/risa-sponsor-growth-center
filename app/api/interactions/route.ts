import { handle, json, fail, body, newId } from "@/lib/api";
import { q, logActivity } from "@/lib/db";
export const dynamic = "force-dynamic";

const TYPES: Record<string, string[]> = {
  outreach_sent: ["sent"], delivered: ["delivered"], replied: ["positive", "neutral", "not_interested", "wrong_contact"],
  meeting_booked: ["scheduled"], meeting_held: ["attended"], opt_out: ["do_not_contact"], introduction_received: ["introduced"], web_inbound: ["interest_submitted"],
};

export const POST = handle(async (req) => {
  const b = await body(req);
  if (!TYPES[b.event_type]) return fail(`event_type must be one of ${Object.keys(TYPES).join(", ")}`);
  const outcome = b.outcome ?? TYPES[b.event_type][0];
  if (!TYPES[b.event_type].includes(outcome)) return fail(`outcome for ${b.event_type} must be one of ${TYPES[b.event_type].join(", ")}`);
  const brand = (await q("SELECT * FROM brands WHERE brand_id=$1", [b.brand_id]))[0];
  if (!brand) return fail("Unknown brand_id");
  const camp = (await q("SELECT * FROM campaigns WHERE sponsor_campaign_id=$1", [b.sponsor_campaign_id]))[0];
  if (!camp) return fail("Unknown sponsor_campaign_id");
  const id = newId("SI");
  const isRoot = ["outreach_sent", "introduction_received", "web_inbound"].includes(b.event_type);
  // follow-on events attach to the latest root attempt for this brand+campaign
  const root = isRoot ? null : (await q(`SELECT interaction_id, attempt_id FROM interactions WHERE brand_id=$1 AND sponsor_campaign_id=$2 AND origin_interaction_id IS NULL ORDER BY occurred_at DESC LIMIT 1`, [brand.brand_id, camp.sponsor_campaign_id]))[0];
  await q(`INSERT INTO interactions (interaction_id, attempt_id, origin_interaction_id, brand_id, contact_id, sponsor_campaign_id, owner_id, channel, event_type, outcome, summary, occurred_at, source)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,now(),'app')`,
    [id, root?.attempt_id ?? newId("SA"), root?.interaction_id ?? null, brand.brand_id, b.contact_id ?? null, camp.sponsor_campaign_id, camp.owner_id, camp.channel, b.event_type, outcome, b.summary ?? "Logged in Growth Center"]);
  await logActivity("user", "log_interaction", brand.brand_name, { id, campaign: camp.campaign_name, event_type: b.event_type, outcome });
  return json({ interaction_id: id }, 201);
});
