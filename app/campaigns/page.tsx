"use client";
import { useRef, useState } from "react";
import { api, useApp, useSnapshot, inr, lakh, pct, label } from "@/components/state";
import { useMeta } from "@/components/useMeta";

function Verdict({ v }: { v: string }) { return <span className={`chip v-${v.split(" ")[0]}`}>{v.toLowerCase()}</span>; }

export default function Campaigns() {
  const { data: s, error } = useSnapshot();
  const meta = useMeta();
  const { bump, toast } = useApp();
  const dlg = useRef<HTMLDialogElement>(null);
  const [edit, setEdit] = useState<any>(null);
  const [form, setForm] = useState<any>({ channel: "introduction", status: "planned" });
  const [err, setErr] = useState<string | null>(null);

  if (error) return <p className="err">{error}</p>;
  if (!s) return <p className="muted">Loading…</p>;

  const openEdit = (c: any) => {
    const ownerId = meta?.team.find((t: any) => t.owner_name === c.owner)?.owner_id ?? "";
    setEdit({ id: c.sponsor_campaign_id, campaign_name: c.campaign_name, status: c.status, budget_inr: c.budget_inr ?? "", spent_inr: c.spent_inr ?? "", owner_id: ownerId });
    setErr(null); dlg.current?.showModal();
  };
  const save = async () => {
    try {
      await api(`/api/campaigns/${edit.id}`, { method: "PATCH", json: edit });
      dlg.current?.close(); bump(); toast("Campaign saved. Analytics refreshed.");
    } catch (e: any) { setErr(e.message); }
  };
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    try { await api("/api/campaigns", { method: "POST", json: form }); setForm({ channel: "introduction", status: "planned" }); bump(); toast("Campaign added."); setErr(null); }
    catch (e: any) { setErr(e.message); }
  };
  const totalBudget = s.campaigns.reduce((t: number, c: any) => t + (c.budget_inr ?? 0), 0);
  const totalSpent = s.campaigns.reduce((t: number, c: any) => t + (c.spent_inr ?? 0), 0);

  return (
    <>
      <h1>Campaigns</h1>
      <p className="sub">Per-campaign funnel and the rule-based call. Source campaigns carry the 2025 history; plan campaigns are next-edition bets with no history yet. Budget and spend are not in the source data, so they stay empty until someone enters them.</p>

      <div className="tablewrap">
        <table>
          <thead><tr>
            <th>Campaign</th><th>Status</th><th className="r">Attempts</th><th className="r">Brands touched</th><th className="r">Responded</th>
            <th className="r">Met</th><th className="r">Qualified</th><th className="r">Opps</th><th className="r">Confirmed</th><th className="r">Value</th>
            <th className="r">Open pipeline</th><th className="r">Budget / spent</th><th>Call</th><th></th>
          </tr></thead>
          <tbody>
            {s.campaigns.map((c: any) => (
              <tr key={c.sponsor_campaign_id} className={c.source === "plan" ? "plan" : ""}>
                <td><strong>{c.campaign_name}</strong><div className="small muted">{label(c.channel)}, {c.owner}{c.source === "plan" ? ", plan" : ""}</div></td>
                <td>{c.status}</td>
                <td className="r num">{c.attempts}</td>
                <td className="r num">{c.brands_touched}</td>
                <td className="r num">{c.brands_responded}<div className="small muted">{pct(c.response_rate)}</div></td>
                <td className="r num">{c.brands_met}<div className="small muted">{pct(c.meeting_rate)}</div></td>
                <td className="r num">{c.qualified_brands}</td>
                <td className="r num">{c.opportunities}</td>
                <td className="r num">{c.confirmed}<div className="small muted">{pct(c.touch_to_confirm_rate)} of touched</div></td>
                <td className="r num">{lakh(c.confirmed_value_inr)}</td>
                <td className="r num">{lakh(c.open_pipeline_inr)}{c.stale_open_deals > 0 && <div className="small stale">{c.stale_open_deals} stale</div>}</td>
                <td className="r num">{c.budget_inr == null ? <span className="muted">not set</span> : <>{inr(c.budget_inr)}<div className="small muted">{inr(c.spent_inr ?? 0)} spent</div></>}</td>
                <td className="wrap" style={{ minWidth: 220, maxWidth: 260 }}><Verdict v={c.decision.verdict} /><div className="small muted">{c.decision.reason}</div></td>
                <td><button className="btn sm" onClick={() => openEdit(c)}>Edit</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small muted">Total budget entered {inr(totalBudget)}, spent {inr(totalSpent)}. Thresholds: stop at 30+ brands touched with meeting rate under 15% and no confirmations; scale at 25%+ touch-to-confirm or 60%+ closed-deal win rate with 3+ wins; change when meetings happen but deals stall.</p>

      <section className="section panel">
        <h2>Add a campaign</h2>
        <form className="formgrid" onSubmit={create}>
          <label className="field">Name<input required value={form.campaign_name ?? ""} onChange={(e) => setForm({ ...form, campaign_name: e.target.value })} /></label>
          <label className="field">Channel<select value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })}>
            {["introduction", "web_inbound", "email", "linkedin", "event", "other"].map((c) => <option key={c} value={c}>{label(c)}</option>)}</select></label>
          <label className="field">Owner<select value={form.owner_id ?? ""} onChange={(e) => setForm({ ...form, owner_id: e.target.value })}>
            <option value="">Unassigned</option>{meta?.team.map((t: any) => <option key={t.owner_id} value={t.owner_id}>{t.owner_name}</option>)}</select></label>
          <label className="field">Budget (₹)<input type="number" min={0} value={form.budget_inr ?? ""} onChange={(e) => setForm({ ...form, budget_inr: e.target.value })} /></label>
          <label className="field">Start<input type="date" value={form.planned_start ?? ""} onChange={(e) => setForm({ ...form, planned_start: e.target.value })} /></label>
          <label className="field">End<input type="date" value={form.planned_end ?? ""} onChange={(e) => setForm({ ...form, planned_end: e.target.value })} /></label>
          <label className="field" style={{ gridColumn: "1 / -1" }}>Objective<input value={form.objective ?? ""} onChange={(e) => setForm({ ...form, objective: e.target.value })} /></label>
          <div><button className="btn primary">Add campaign</button></div>
        </form>
        {err && !edit && <p className="err">{err}</p>}
      </section>

      <dialog ref={dlg} onClose={() => setEdit(null)}>
        {edit && (
          <form onSubmit={(e) => { e.preventDefault(); save(); }}>
            <h2>Edit campaign</h2>
            <div className="formgrid">
              <label className="field" style={{ gridColumn: "1 / -1" }}>Name<input value={edit.campaign_name} onChange={(e) => setEdit({ ...edit, campaign_name: e.target.value })} /></label>
              <label className="field">Status<select value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })}>
                {["planned", "active", "paused", "stopped", "completed"].map((x) => <option key={x}>{x}</option>)}</select></label>
              <label className="field">Owner<select value={edit.owner_id} onChange={(e) => setEdit({ ...edit, owner_id: e.target.value })}>
                {meta?.team.map((t: any) => <option key={t.owner_id} value={t.owner_id}>{t.owner_name}</option>)}</select></label>
              <label className="field">Budget (₹)<input type="number" min={0} value={edit.budget_inr} onChange={(e) => setEdit({ ...edit, budget_inr: e.target.value })} /></label>
              <label className="field">Spent (₹)<input type="number" min={0} value={edit.spent_inr} onChange={(e) => setEdit({ ...edit, spent_inr: e.target.value })} /></label>
            </div>
            {err && <p className="err">{err}</p>}
            <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
              <button className="btn primary">Save changes</button>
              <button type="button" className="btn" onClick={() => dlg.current?.close()}>Cancel</button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}
