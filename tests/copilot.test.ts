// Exercises every copilot tool against the live database layer, and runs the agent loop with a scripted model
// (no network) to prove the tool-call -> tool-result -> answer cycle and the confirm-before-write rule.
process.env.PGLITE_DIR = "memory";
delete process.env.DATABASE_URL;
import test from "node:test";
import assert from "node:assert/strict";
import { runTool, executeAction, calc, TOOL_DECLARATIONS } from "../lib/tools";
import { runAgent, type ModelClient } from "../lib/agent";
import { q } from "../lib/db";

const ctx = { uiAsOf: "2025-04-20", sessionId: "t" };

test("calculator is exact and safe", () => {
  assert.equal(calc("2240000 / 24"), 93333.333333);
  assert.equal(calc("(28 - 24) * 93,333"), 373332);
  assert.equal(calc("2^10 % 7"), 2);
  assert.throws(() => calc("process.exit()"));
  assert.throws(() => calc("1/0"));
});

test("every declared tool runs", async () => {
  const args: Record<string, any> = {
    get_overview: {}, get_funnel: { group_by: "channel" }, get_campaign_performance: { campaign: "linkedin" },
    list_opportunities: { only_stale: true, sort_by: "proposed_value", limit: 5 }, get_entity: { query: "Beardo" },
    get_trend: { as_of: "2025-03-01" }, compare_snapshots: { from_date: "2025-02-28", to_date: "2025-03-31" },
    list_tasks: { status: "open" }, get_recent_changes: {}, get_data_coverage: {}, calculate: { expression: "1+1" },
    propose_action: { actions: [{ action_type: "create_task", title: "Call Cedar Works", owner_name: "Meera Iyer", rationale: "r", evidence: "e" }, { action_type: "update_campaign", campaign: "Past Conversation Revival", status: "paused", rationale: "r", evidence: "e" }] },
  };
  for (const t of TOOL_DECLARATIONS) {
    const r = await runTool(t.name, args[t.name], ctx);
    assert.ok(!r.error, `${t.name}: ${r.error}`);
    if (t.name === "propose_action") assert.equal(r.action_ids.length, 2, "one call proposes both actions");
  }
  const beardo = await runTool("get_entity", { query: "Beardo" }, ctx);
  assert.equal(beardo.type, "brand");
  assert.equal(beardo.activations.length, 1);
  const amb = await runTool("get_entity", { query: "Aster" }, ctx);
  assert.equal(amb.type, "ambiguous");
  const none = await runTool("get_entity", { query: "Zomato" }, ctx);
  assert.equal(none.type, "not_found");
  const li = await runTool("get_campaign_performance", { campaign: "linkedin" }, ctx);
  assert.equal(li.campaign.decision.verdict, "CHANGE");
  const feb = await runTool("get_overview", { as_of: "2025-02-28" }, ctx);
  assert.equal(feb.kpis.confirmed_partnerships, 8);
  const bad = await runTool("get_overview", { as_of: "31/03/2025" }, ctx).catch((e) => ({ error: e.message }));
  assert.ok(bad.error);
});

test("proposals never write until confirmed", async () => {
  const before = (await q("SELECT count(*)::int AS n FROM tasks"))[0].n;
  const r = await runTool("propose_action", { action_type: "update_campaign", campaign: "Brand Discovery Email", status: "paused", rationale: "0 confirmed from 91 brands", evidence: "get_campaign_performance" }, ctx);
  assert.equal(r.status, "PENDING_USER_CONFIRMATION");
  let camp = (await q("SELECT status FROM campaigns WHERE sponsor_campaign_id='SC01'"))[0];
  assert.equal(camp.status, "completed");
  await executeAction(r.action_id, "confirm");
  camp = (await q("SELECT status FROM campaigns WHERE sponsor_campaign_id='SC01'"))[0];
  assert.equal(camp.status, "paused");
  const t2 = await runTool("propose_action", { action_type: "create_task", title: "Rejected one", rationale: "r", evidence: "e" }, ctx);
  await executeAction(t2.action_id, "reject");
  assert.equal((await q("SELECT count(*)::int AS n FROM tasks"))[0].n, before);
});

test("agent loop: tool call, result, grounded answer", async () => {
  const seen: any[] = [];
  const script: ModelClient = {
    async generate({ contents }) {
      seen.push(contents.at(-1));
      if (seen.length === 1) return { parts: [{ functionCall: { name: "get_overview", args: {} } }, { functionCall: { name: "calculate", args: { expression: "28 - 24" } } }] };
      const fr = contents.at(-1).parts;
      const ov = fr[0].functionResponse.response.result;
      const gap = fr[1].functionResponse.response.result.result;
      return { parts: [{ text: `Confirmed ${ov.kpis.confirmed_partnerships} of ${ov.targets.confirmed_partnerships_goal}; gap ${gap}.` }] };
    },
  };
  const r = await runAgent([{ role: "user", content: "How far from target?" }], ctx, script);
  assert.equal(r.text, "Confirmed 24 of 28; gap 4.");
  assert.deepEqual(r.toolCalls.map((t) => t.name), ["get_overview", "calculate"]);
});

test("Groq (OpenAI-style) loop: tool_calls, tool messages, grounded answer", async () => {
  const { runAgent } = await import("../lib/agent");
  let n = 0;
  const chat = {
    model: "scripted",
    async complete({ messages, tools }: any) {
      n++;
      assert.ok(tools.length >= 12 && tools[0].type === "function");
      if (n === 1) return { content: null, tool_calls: [{ id: "c1", type: "function", function: { name: "get_campaign_performance", arguments: JSON.stringify({ campaign: "Brand Discovery Email" }) } }] };
      if (n === 2) {
        const r = JSON.parse(messages.at(-1).content);
        assert.equal(messages.at(-1).role, "tool");
        return { content: null, tool_calls: [{ id: "c2", type: "function", function: { name: "calculate", arguments: JSON.stringify({ expression: `${r.campaign.meetings_held} / ${r.campaign.brands_touched} * 100` }) } }] };
      }
      const calc = JSON.parse(messages.at(-1).content);
      return { content: `Verdict STOP; meeting rate ${calc.result.toFixed(1)}%.` };
    },
  };
  const r = await runAgent([{ role: "user", content: "Should we stop cold email?" }], ctx, chat as any);
  assert.equal(r.text, "Verdict STOP; meeting rate 7.7%.");
  assert.deepEqual(r.toolCalls.map((t) => t.name), ["get_campaign_performance", "calculate"]);
});
