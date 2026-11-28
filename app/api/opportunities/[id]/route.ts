import { handle, json, fail, body, int, newId } from "@/lib/api";
import { q, logActivity } from "@/lib/db";
import { STAGES } from "@/lib/analytics";
export const dynamic = "force-dynamic";

/** Records a new full-state version of the opportunity (history is append-only, so past snapshots stay intact). */
export const POST = handle(async (req, ctx) => {
  const { id } = await ctx.params;
  const b = await body(req);
  const opp = (await q("SELECT * FROM opportunities WHERE opportunity_id=$1", [id]))[0];
  if (!opp) return fail("Opportunity not found", 404);
  const cur = (await q("SELECT * FROM opportunity_history WHERE opportunity_id=$1 ORDER BY effective_at DESC, history_id DESC LIMIT 1", [id]))[0];
  const stage = b.stage ?? cur?.stage ?? "prospecting";
  if (!(STAGES as readonly string[]).includes(stage)) return fail(`stage must be one of ${STAGES.join(", ")}`);
  const proposed = "proposed_value_inr" in b ? int(b.proposed_value_inr) : cur?.proposed_value_inr ?? null;
  let confirmed = "confirmed_value_inr" in b ? int(b.confirmed_value_inr) : cur?.confirmed_value_inr ?? 0;
  if (stage === "partner_confirmed" && !confirmed) confirmed = proposed ?? 0;
  if (stage !== "partner_confirmed") confirmed = 0; // dataset rule: zero unless stage is partner_confirmed
  const owner = b.owner_id ?? cur?.owner_id ?? null;
  const hid = newId("OH");
  await q(`INSERT INTO opportunity_history (history_id, opportunity_id, stage, proposed_value_inr, confirmed_value_inr, owner_id, effective_at, source, note)
           VALUES ($1,$2,$3,$4,$5,$6,now(),'app',$7)`, [hid, id, stage, proposed, confirmed, owner, b.note ?? null]);
  await logActivity("user", "opportunity_version", opp.opportunity_name, { history_id: hid, from: { stage: cur?.stage, proposed: cur?.proposed_value_inr, confirmed: cur?.confirmed_value_inr, owner: cur?.owner_id }, to: { stage, proposed, confirmed, owner }, note: b.note });
  return json({ history_id: hid, stage, proposed_value_inr: proposed, confirmed_value_inr: confirmed });
});
