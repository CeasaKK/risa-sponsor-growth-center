import { handle, json, fail, body, int, isDate, newId } from "@/lib/api";
import { q, logActivity } from "@/lib/db";
export const dynamic = "force-dynamic";

export const POST = handle(async (req) => {
  const b = await body(req);
  const amt = int(b.amount_inr);
  if (!amt || amt <= 0) return fail("amount_inr must be a positive number");
  const opp = (await q("SELECT o.*, b.brand_name FROM opportunities o JOIN brands b USING (brand_id) WHERE opportunity_id=$1", [b.opportunity_id]))[0];
  if (!opp) return fail("Unknown opportunity_id");
  const at = isDate(b.received_on) ? `${b.received_on}T12:00:00+05:30` : new Date().toISOString();
  const id = newId("PAY");
  await q("INSERT INTO payments (payment_id, opportunity_id, amount_inr, received_at, method, note) VALUES ($1,$2,$3,$4,$5,$6)", [id, opp.opportunity_id, amt, at, b.method ?? "bank_transfer", b.note ?? null]);
  await logActivity("user", "log_payment", opp.brand_name, { id, amount_inr: amt, received_at: at });
  return json({ payment_id: id }, 201);
});
