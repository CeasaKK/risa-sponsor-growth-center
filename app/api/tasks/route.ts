import { handle, json, fail, body } from "@/lib/api";
import { q, logActivity } from "@/lib/db";
export const dynamic = "force-dynamic";

export const GET = handle(async () => json({ tasks: await q("SELECT * FROM tasks ORDER BY (status='done'), due_date NULLS LAST, task_id") }));

export const POST = handle(async (req) => {
  const b = await body(req);
  if (!b.title?.trim()) return fail("title is required");
  const r = await q(`INSERT INTO tasks (title, description, owner_name, due_date, status, priority, sponsor_campaign_id, opportunity_id, brand_id, created_by)
                     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'user') RETURNING task_id`,
    [b.title.trim(), b.description ?? null, b.owner_name ?? null, b.due_date || null, b.status ?? "todo", b.priority ?? "medium", b.sponsor_campaign_id || null, b.opportunity_id || null, b.brand_id || null]);
  await logActivity("user", "create_task", b.title, b);
  return json({ task_id: r[0].task_id }, 201);
});
