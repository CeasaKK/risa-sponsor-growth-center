// Cross-checks the TypeScript analytics engine against figures computed independently in Python from the raw xlsx.
process.env.PGLITE_DIR = "memory";
delete process.env.DATABASE_URL;
import test from "node:test";
import assert from "node:assert/strict";
import { loadData, snapshot, trend } from "../lib/analytics";

test("snapshots match independent Python baseline", async () => {
  const d = await loadData();
  const end = snapshot(d, "2025-04-20");
  assert.equal(end.kpis.confirmed_partnerships, 24);
  assert.equal(end.kpis.confirmed_value_inr, 2240000);
  assert.equal(end.kpis.confirmed_cash_value_inr, 2000000);
  assert.equal(end.kpis.qualified_brands, 60);
  assert.deepEqual(end.qualification_mix, { dormant: 63, qualified: 60, engaged: 28, unqualified: 21, unreviewed: 8 });
  assert.equal(end.kpis.open_pipeline_inr, 1440000);
  assert.equal(end.targets?.confirmed_partnerships_goal, 28);
  assert.equal(end.targets?.qualified_brands_goal, 55);
  const feb = snapshot(d, "2025-02-28");
  assert.equal(feb.kpis.confirmed_partnerships, 8);
  assert.equal(feb.kpis.confirmed_value_inr, 700000);
  assert.equal(feb.kpis.qualified_brands, 39);
  assert.equal(feb.targets?.confirmed_partnerships_goal, 20, "revised plan must not leak into February");
  const mar = snapshot(d, "2025-03-31");
  assert.equal(mar.kpis.confirmed_partnerships, 23);
  assert.equal(mar.kpis.confirmed_value_inr, 2090000);
  const byName = Object.fromEntries(end.campaigns.map((c) => [c.campaign_name, c]));
  assert.equal(byName["Warm Partner Introductions"].confirmed, 8);
  assert.equal(byName["Creator Network Referrals"].confirmed_value_inr, 785000);
  assert.equal(byName["Brand Discovery Email"].brands_touched, 91);
  assert.equal(byName["Brand Discovery Email"].confirmed, 0);
  assert.equal(byName["Brand Discovery Email"].decision.verdict, "STOP");
  assert.equal(byName["Brand Leader LinkedIn"].withdrawn, 1, "O006 was confirmed then withdrawn");
  console.log(Object.values(byName).map((c) => `${c.campaign_name}: ${c.decision.verdict}`).join(" | "));
  console.log("latest:", JSON.stringify(snapshot(d, "latest").kpis));
  console.log("trend points", trend(d).length, trend(d).at(-1));
  console.log("stale", end.stale_deals.length, "stageprob", JSON.stringify(end.stage_win_probability));
});
