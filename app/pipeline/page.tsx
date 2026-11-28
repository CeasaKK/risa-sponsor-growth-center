"use client";
import { useMemo, useRef, useState } from "react";
import { api, useApp, useSnapshot, inr, pct, label } from "@/components/state";
import { useMeta } from "@/components/useMeta";

const STAGES = ["prospecting", "contacted", "proposal_sent", "negotiating", "partner_confirmed", "lost", "withdrawn"];
const EVENTS: Record<string, string[]> = {
  outreach_sent: ["sent"], replied: ["positive", "neutral", "not_interested", "wrong_contact"], meeting_booked: ["scheduled"],
  meeting_held: ["attended"], introduction_received: ["introduced"], web_inbound: ["interest_submitted"], opt_out: ["do_not_contact"],
};

export default function Pipeline() {
  const { data: s, error } = useSnapshot();
  const meta = useMeta();
  const { bump, toast, asOf } = useApp();
  const dlg = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<string | null>(null);
  const [f, setF] = useState<any>({});
  const [err, setErr] = useState<string | null>(null);
  const [filter, setFilter] = useState({ stage: "", campaign: "", owner: "", q: "", stale: false });

  const rows = useMemo(() => {
    if (!s) return [];
    return s.opportunities.filter((o: any) =>
      (!filter.stage || (filter.stage === "open" ? ["prospecting", "contacted", "proposal_sent", "negotiating"].includes(o.stage) : o.stage === filter.stage)) &&
      (!filter.campaign || o.sponsor_campaign_id === filter.campaign) && (!filter.owner || o.owner === filter.owner) &&
      (!filter.stale || o.stale) && (!filter.q || `${o.brand_name} ${o.opportunity_id}`.toLowerCase().includes(filter.q.toLowerCase())))
      .sort((a: any, b: any) => STAGES.indexOf(a.stage) - STAGES.indexOf(b.stage) || (b.proposed_value_inr ?? 0) - (a.proposed_value_inr ?? 0));
  }, [s, filter]);

  if (error) return <p className="err">{error}</p>;
  if (!s) return <p className="muted">Loading…</p>;

  const open = (m: string, init: any) => { setMode(m); setF(init); setErr(null); dlg.current?.showModal(); };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (mode === "stage") await api(`/api/opportunities/${f.opportunity_id}`, { method: "POST", json: f });
      if (mode === "payment") await api("/api/payments", { method: "POST", json: f });
      if (mode === "new") await api("/api/opportunities", { method: "POST", json: f });
      if (mode === "interaction") await api("/api/interactions", { method: "POST", json: f });
      if (mode === "qual") await api("/api/qualification", { method: "POST", json: f });
      dlg.current?.close(); bump();
      toast({ stage: "New stage version saved.", payment: "Payment logged.", new: "Opportunity created.", interaction: "Interaction logged.", qual: "Qualification updated." }[mode!] + " Analytics refreshed.");
    } catch (e: any) { setErr(e.message); }
  };
  const owners = [...new Set(s.opportunities.map((o: any) => o.owner).filter(Boolean))] as string[];
  const srcCampaigns = s.campaigns;

  return (
    <>
      <h1>Pipeline</h1>
      <p className="sub">Every edit is saved as a new dated version, so earlier snapshots stay exactly as they were. Switch the snapshot to Latest to see your edits.{asOf !== "latest" && <strong> You are viewing {asOf}; new edits appear under Latest.</strong>}</p>

      <div className="toolbar">
        <input placeholder="Search brand or ID" value={filter.q} onChange={(e) => setFilter({ ...filter, q: e.target.value })} aria-label="Search" />
        <select value={filter.stage} onChange={(e) => setFilter({ ...filter, stage: e.target.value })} aria-label="Stage">
          <option value="">All stages</option><option value="open">Open only</option>{STAGES.map((x) => <option key={x} value={x}>{label(x)}</option>)}
        </select>
        <select value={filter.campaign} onChange={(e) => setFilter({ ...filter, campaign: e.target.value })} aria-label="Campaign">
          <option value="">All campaigns</option>{srcCampaigns.map((c: any) => <option key={c.sponsor_campaign_id} value={c.sponsor_campaign_id}>{c.campaign_name}</option>)}
        </select>
        <select value={filter.owner} onChange={(e) => setFilter({ ...filter, owner: e.target.value })} aria-label="Owner">
          <option value="">All owners</option>{owners.map((o) => <option key={o}>{o}</option>)}
        </select>
        <label className="small"><input type="checkbox" checked={filter.stale} onChange={(e) => setFilter({ ...filter, stale: e.target.checked })} /> Stale only</label>
        <span style={{ flex: 1 }} />
        <button className="btn" onClick={() => open("interaction", { event_type: "replied", outcome: "positive" })}>Log interaction</button>
        <button className="btn" onClick={() => open("qual", { qualification_status: "qualified" })}>Update qualification</button>
        <button className="btn primary" onClick={() => open("new", { support_type: "cash" })}>New opportunity</button>
      </div>

      <div className="tablewrap">
        <table>
          <thead><tr><th>Brand</th><th>Stage</th><th>Campaign</th><th>Owner</th><th>Type</th><th className="r">Proposed</th><th className="r">Confirmed</th><th className="r">Cash received</th><th className="r">Days idle</th><th className="r">Win prob.</th><th></th></tr></thead>
          <tbody>
            {rows.map((o: any) => (
              <tr key={o.opportunity_id}>
                <td><strong>{o.brand_name}</strong><div className="small muted">{o.opportunity_id}, {o.industry}</div></td>
                <td><span className={`chip st st-${o.stage}`}>{label(o.stage)}</span>{o.source === "app" && <div className="small muted">added in app</div>}</td>
                <td>{o.campaign_name}</td><td>{o.owner}</td><td>{label(o.support_type)}</td>
                <td className="r num">{inr(o.proposed_value_inr)}</td>
                <td className="r num">{o.confirmed_value_inr ? inr(o.confirmed_value_inr) : "–"}</td>
                <td className="r num">{o.cash_received_inr ? inr(o.cash_received_inr) : "–"}</td>
                <td className={`r num ${o.stale ? "stale" : ""}`}>{o.days_since_change}</td>
                <td className="r num" title={o.win_probability_basis}>{o.win_probability == null ? "–" : pct(o.win_probability)}</td>
                <td style={{ whiteSpace: "nowrap" }}>
                  <button className="btn sm" onClick={() => open("stage", { opportunity_id: o.opportunity_id, brand: o.brand_name, stage: o.stage, proposed_value_inr: o.proposed_value_inr ?? "", confirmed_value_inr: o.confirmed_value_inr || "", owner_id: o.owner_id ?? "" })}>Update</button>{" "}
                  {o.stage === "partner_confirmed" && o.support_type === "cash" && <button className="btn sm" onClick={() => open("payment", { opportunity_id: o.opportunity_id, brand: o.brand_name, amount_inr: "", method: "bank_transfer" })}>Log payment</button>}
                </td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={11} className="muted">No opportunities match these filters.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="small muted">{rows.length} shown. Win probability uses the same campaign&apos;s closed-deal win rate (pooled stage rate if it has fewer than 3 closed deals) and is 0 for stale deals or once the event has started. It is an estimate, not data.</p>

      <dialog ref={dlg} onClose={() => setMode(null)}>
        {mode && (
          <form onSubmit={submit}>
            <h2>{{ stage: `Update ${f.brand}`, payment: `Log payment from ${f.brand}`, new: "New opportunity", interaction: "Log an interaction", qual: "Update brand qualification" }[mode]}</h2>
            <div className="formgrid">
              {mode === "stage" && <>
                <label className="field">Stage<select value={f.stage} onChange={(e) => setF({ ...f, stage: e.target.value })}>{STAGES.map((x) => <option key={x} value={x}>{label(x)}</option>)}</select></label>
                <label className="field">Proposed value (₹)<input type="number" min={0} value={f.proposed_value_inr} onChange={(e) => setF({ ...f, proposed_value_inr: e.target.value })} /></label>
                <label className="field">Confirmed value (₹)<input type="number" min={0} disabled={f.stage !== "partner_confirmed"} placeholder={f.stage === "partner_confirmed" ? "defaults to proposed" : "only when confirmed"} value={f.confirmed_value_inr} onChange={(e) => setF({ ...f, confirmed_value_inr: e.target.value })} /></label>
                <label className="field">Owner<select value={f.owner_id} onChange={(e) => setF({ ...f, owner_id: e.target.value })}>{meta?.team.map((t: any) => <option key={t.owner_id} value={t.owner_id}>{t.owner_name}</option>)}</select></label>
                <label className="field" style={{ gridColumn: "1 / -1" }}>Note<input value={f.note ?? ""} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="What happened" /></label>
              </>}
              {mode === "payment" && <>
                <label className="field">Amount (₹)<input required type="number" min={1} value={f.amount_inr} onChange={(e) => setF({ ...f, amount_inr: e.target.value })} /></label>
                <label className="field">Received on<input type="date" value={f.received_on ?? ""} onChange={(e) => setF({ ...f, received_on: e.target.value })} /></label>
                <label className="field">Method<select value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}>{["bank_transfer", "upi", "cheque", "other"].map((x) => <option key={x} value={x}>{label(x)}</option>)}</select></label>
              </>}
              {(mode === "new" || mode === "interaction" || mode === "qual") && (
                <label className="field">Brand<select required value={f.brand_id ?? ""} onChange={(e) => setF({ ...f, brand_id: e.target.value })}>
                  <option value="">Choose a brand</option>{meta?.brands.map((b: any) => <option key={b.brand_id} value={b.brand_id}>{b.brand_name} ({b.brand_id})</option>)}</select></label>
              )}
              {(mode === "new" || mode === "interaction") && (
                <label className="field">Campaign<select required value={f.sponsor_campaign_id ?? ""} onChange={(e) => setF({ ...f, sponsor_campaign_id: e.target.value })}>
                  <option value="">Choose a campaign</option>{srcCampaigns.map((c: any) => <option key={c.sponsor_campaign_id} value={c.sponsor_campaign_id}>{c.campaign_name}</option>)}</select></label>
              )}
              {mode === "new" && <>
                <label className="field">Proposed value (₹)<input type="number" min={0} value={f.proposed_value_inr ?? ""} onChange={(e) => setF({ ...f, proposed_value_inr: e.target.value })} /></label>
                <label className="field">Support type<select value={f.support_type} onChange={(e) => setF({ ...f, support_type: e.target.value })}><option value="cash">cash</option><option value="in_kind">in kind</option></select></label>
                <label className="field">Owner<select value={f.owner_id ?? ""} onChange={(e) => setF({ ...f, owner_id: e.target.value })}><option value="">Unassigned</option>{meta?.team.map((t: any) => <option key={t.owner_id} value={t.owner_id}>{t.owner_name}</option>)}</select></label>
              </>}
              {mode === "interaction" && <>
                <label className="field">Event<select value={f.event_type} onChange={(e) => setF({ ...f, event_type: e.target.value, outcome: EVENTS[e.target.value][0] })}>{Object.keys(EVENTS).map((x) => <option key={x} value={x}>{label(x)}</option>)}</select></label>
                <label className="field">Outcome<select value={f.outcome} onChange={(e) => setF({ ...f, outcome: e.target.value })}>{EVENTS[f.event_type].map((x) => <option key={x} value={x}>{label(x)}</option>)}</select></label>
                <label className="field" style={{ gridColumn: "1 / -1" }}>Summary<input value={f.summary ?? ""} onChange={(e) => setF({ ...f, summary: e.target.value })} /></label>
              </>}
              {mode === "qual" && <>
                <label className="field">Status<select value={f.qualification_status} onChange={(e) => setF({ ...f, qualification_status: e.target.value })}>{["unreviewed", "engaged", "qualified", "unqualified", "dormant"].map((x) => <option key={x}>{x}</option>)}</select></label>
                <label className="field" style={{ gridColumn: "1 / -1" }}>Reason<input value={f.reason ?? ""} onChange={(e) => setF({ ...f, reason: e.target.value })} /></label>
              </>}
            </div>
            {err && <p className="err">{err}</p>}
            <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
              <button className="btn primary">Save</button>
              <button type="button" className="btn" onClick={() => dlg.current?.close()}>Cancel</button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}
