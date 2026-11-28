import { handle, json, fail, body, int, newId } from "@/lib/api";
import { q, logActivity } from "@/lib/db";
export const dynamic = "force-dynamic";

export const POST = handle(async (req) => {
  const b = await body(req);
  const qb = int(b.qualified_brands_goal), cp = int(b.confirmed_partnerships_goal);
  if (qb == null || cp == null) return fail("qualified_brands_goal and confirmed_partnerships_goal are required");
  const id = newId("TG");
  await q(`INSERT INTO targets (target_id, effective_at, qualified_brands_goal, confirmed_partnerships_goal, confirmed_value_goal_inr, cash_collected_goal_inr, target_version, source)
           VALUES ($1,now(),$2,$3,$4,$5,$6,'app')`, [id, qb, cp, int(b.confirmed_value_goal_inr), int(b.cash_collected_goal_inr), b.target_version || "Updated in Growth Center"]);
  await logActivity("user", "new_target_version", b.target_version || id, b);
  return json({ target_id: id }, 201);
});
