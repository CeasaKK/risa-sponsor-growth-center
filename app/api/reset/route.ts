import { handle, json, body, fail } from "@/lib/api";
import { getDb, ensureReady, resetReady } from "@/lib/db";
import { resetDatabase } from "@/lib/seed";
export const dynamic = "force-dynamic";

/** Restores the original RISA dataset (plus the seeded plan). Wipes all app edits, tasks and chats. */
export const POST = handle(async (req) => {
  const b = await body(req);
  if (b.confirm !== "RESET") return fail('Send {"confirm":"RESET"} to reset');
  await resetDatabase(await getDb());
  resetReady();
  await ensureReady();
  return json({ ok: true });
});
