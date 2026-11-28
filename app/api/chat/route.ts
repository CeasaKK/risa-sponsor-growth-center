import { handle, json, fail, body } from "@/lib/api";
import { q } from "@/lib/db";
import { runAgent } from "@/lib/agent";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export const GET = handle(async (req) => {
  const sid = new URL(req.url).searchParams.get("sessionId");
  if (!sid) return json({ messages: [] });
  const rows = await q("SELECT role, content, meta FROM chat_messages WHERE session_id=$1 ORDER BY id", [sid]);
  const ids = rows.flatMap((r) => (r.meta?.actionIds ?? []) as number[]);
  const actions = ids.length ? await q("SELECT * FROM pending_actions WHERE action_id = ANY($1::int[])", [ids]) : [];
  return json({ messages: rows, actions });
});

export const POST = handle(async (req) => {
  const b = await body(req);
  const message = String(b.message ?? "").trim();
  const sessionId = String(b.sessionId ?? "").slice(0, 64);
  if (!message || !sessionId) return fail("message and sessionId are required");
  if (!process.env.GROQ_API_KEY && !process.env.GEMINI_API_KEY) return fail("The copilot is not configured: set GROQ_API_KEY (or GEMINI_API_KEY) in the environment.", 503);
  const prior = await q("SELECT role, content FROM chat_messages WHERE session_id=$1 ORDER BY id DESC LIMIT 12", [sessionId]);
  const history = [...prior.reverse(), { role: "user", content: message }] as any[];
  await q("INSERT INTO chat_messages (session_id, role, content) VALUES ($1,'user',$2)", [sessionId, message]);
  const result = await runAgent(history, { uiAsOf: b.asOf || "latest", sessionId });
  await q("INSERT INTO chat_messages (session_id, role, content, meta) VALUES ($1,'assistant',$2,$3)",
    [sessionId, result.text, JSON.stringify({ toolCalls: result.toolCalls, actionIds: result.actionIds, model: result.model })]);
  const actions = result.actionIds.length ? await q("SELECT * FROM pending_actions WHERE action_id = ANY($1::int[])", [result.actionIds]) : [];
  return json({ reply: result.text, toolCalls: result.toolCalls, actions });
});
