import { handle, json, fail, body } from "@/lib/api";
import { q, logActivity } from "@/lib/db";
export const dynamic = "force-dynamic";

const FIELDS = ["title", "description", "owner_name", "due_date", "status", "priority", "sponsor_campaign_id", "opportunity_id"];

export const PATCH = handle(async (req, ctx) => {
  const { id } = await ctx.params;
  const b = await body(req);
  const cur = (await q("SELECT * FROM tasks WHERE task_id=$1", [Number(id)]))[0];
  if (!cur) return fail("Task not found", 404);
  if (b.status && !["todo", "doing", "blocked", "done"].includes(b.status)) return fail("status must be todo, doing, blocked or done");
  const next = Object.fromEntries(FIELDS.map((f) => [f, f in b ? (b[f] === "" ? null : b[f]) : cur[f]]));
  await q(`UPDATE tasks SET title=$2, description=$3, owner_name=$4, due_date=$5, status=$6, priority=$7, sponsor_campaign_id=$8, opportunity_id=$9, updated_at=now() WHERE task_id=$1`,
    [cur.task_id, ...FIELDS.map((f) => next[f])]);
  await logActivity("user", "update_task", cur.title, Object.fromEntries(FIELDS.filter((f) => String(next[f] ?? "") !== String(cur[f] ?? "")).map((f) => [f, { from: cur[f], to: next[f] }])));
  return json({ ok: true });
});

export const DELETE = handle(async (_req, ctx) => {
  const { id } = await ctx.params;
  const cur = (await q("SELECT * FROM tasks WHERE task_id=$1", [Number(id)]))[0];
  if (!cur) return fail("Task not found", 404);
  await q("DELETE FROM tasks WHERE task_id=$1", [cur.task_id]);
  await logActivity("user", "delete_task", cur.title, {});
  return json({ ok: true });
});
