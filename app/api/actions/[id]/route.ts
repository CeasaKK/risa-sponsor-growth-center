import { handle, json, fail, body } from "@/lib/api";
import { executeAction } from "@/lib/tools";
export const dynamic = "force-dynamic";

export const POST = handle(async (req, ctx) => {
  const { id } = await ctx.params;
  const b = await body(req);
  if (!["confirm", "reject"].includes(b.decision)) return fail("decision must be confirm or reject");
  return json(await executeAction(Number(id), b.decision));
});
