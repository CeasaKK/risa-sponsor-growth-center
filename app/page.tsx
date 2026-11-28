"use client";
import Link from "next/link";
import { useSnapshot, inr, lakh, pct, label } from "@/components/state";
import { ProgressChart, ActivityChart } from "@/components/Charts";

function Verdict({ v }: { v: string }) { return <span className={`chip v-${v.split(" ")[0]}`}>{v.toLowerCase()}</span>; }

export default function Overview() {
  const { data: s, error } = useSnapshot();
  if (error) return <p className="err">Could not load data: {error}</p>;
  if (!s) return <p className="muted">Loading snapshot…</p>;
  const k = s.kpis, t = s.targets;
  const max = Math.max(...s.funnel.map((f: any) => f.count), 1);
  const decided = s.campaigns.filter((c: any) => c.source !== "plan");

  return (
    <>
      <h1>Sponsorship overview</h1>
      <p className="sub">
        {t ? <>Target in force: <strong>{t.version}</strong> ({t.confirmed_partnerships_goal} confirmed partnerships, {t.qualified_brands_goal} qualified brands). </> : "No target set yet. "}
        Brand steps are shown as a share of brands touched, deal steps as a share of opportunities created. A brand can be qualified without a logged meeting, so steps are populations, not a strict sequence.
      </p>

      <section className="panel" aria-label="Sponsor funnel">
        <div className="ribbon">
          {s.funnel.map((f: any, i: number) => {
            // brand steps are compared with brands touched; deal steps with opportunities created
            const base = f.unit === "brands" ? s.funnel[1] : s.funnel[5];
            const note = i === 0 ? "brands in research" : i === 1 ? `${pct(f.count / Math.max(1, s.funnel[0].count))} of target brands` : i === 5 ? `${s.kpis.brands_with_opportunity} brands, deals from here` : `${pct(base.count ? f.count / base.count : null)} of ${f.unit === "brands" ? "touched" : "opportunities"}`;
            return (
              <div className="step" key={f.step}>
                <span className="val num">{f.count}</span>
                <div className="bar" style={{ height: Math.max(4, Math.round((f.count / max) * 120)) }} />
                <div className="ribbon-base" />
                <div className="name">{f.step}</div>
                <div className="drop">{note}</div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="section kpis" aria-label="Key numbers">
        <div className="kpi">
          <span className="k">Confirmed partnerships</span>
          <span className="v num">{k.confirmed_partnerships}{t && <span className="muted" style={{ fontSize: 16 }}> / {t.confirmed_partnerships_goal}</span>}</span>
          {t && <div className={`meter ${k.confirmed_partnerships >= t.confirmed_partnerships_goal ? "ok" : ""}`}><span style={{ width: `${Math.min(100, (t.confirmed_attainment ?? 0) * 100)}%` }} /></div>}
          <div className="note">{t ? (t.confirmed_gap ? `${t.confirmed_gap} short of goal` : "Goal met") : ""}</div>
        </div>
        <div className="kpi">
          <span className="k">Qualified brands</span>
          <span className="v num">{k.qualified_brands}{t && <span className="muted" style={{ fontSize: 16 }}> / {t.qualified_brands_goal}</span>}</span>
          {t && <div className={`meter ${k.qualified_brands >= t.qualified_brands_goal ? "ok" : ""}`}><span style={{ width: `${Math.min(100, (t.qualified_attainment ?? 0) * 100)}%` }} /></div>}
          <div className="note">{t ? (t.qualified_gap ? `${t.qualified_gap} short of goal` : "Goal met") : ""}</div>
        </div>
        <div className="kpi">
          <span className="k">Confirmed value</span>
          <span className="v num">{lakh(k.confirmed_value_inr)}</span>
          <div className="note">{lakh(k.confirmed_cash_value_inr)} cash deals, {lakh(k.confirmed_in_kind_value_inr)} in-kind. Reported value, not money received.</div>
        </div>
        <div className="kpi cash">
          <span className="k">Cash collected</span>
          <span className="v num">{inr(k.cash_collected_inr)}</span>
          <div className="note">{k.cash_collected_inr ? "From payments logged in Pipeline." : "The source data has no receipts. Log payments in Pipeline."}</div>
        </div>
        <div className="kpi">
          <span className="k">Open pipeline</span>
          <span className="v num">{lakh(k.open_pipeline_inr)}</span>
          <div className="note">{k.open_opportunities} open deals. Weighted estimate {lakh(k.weighted_pipeline_inr)}{s.event_started_by_reference ? " (0 once the event has started)" : ""}.</div>
        </div>
        <div className="kpi">
          <span className="k">Stale open deals</span>
          <span className="v num" style={{ color: k.stale_open_deals ? "var(--amber)" : undefined }}>{k.stale_open_deals}</span>
          <div className="note">No stage change for 14+ days.</div>
        </div>
      </section>

      <div className="section grid2">
        <section className="panel">
          <h2>Progress against target</h2>
          <ProgressChart data={s.trend} />
        </section>
        <section className="panel">
          <h2>What to scale, change or stop</h2>
          <table>
            <thead><tr><th>Campaign</th><th className="r">Touched</th><th className="r">Confirmed</th><th>Call</th></tr></thead>
            <tbody>
              {decided.map((c: any) => (
                <tr key={c.sponsor_campaign_id} title={c.decision.reason}>
                  <td>{c.campaign_name}<div className="small muted">{label(c.channel)}</div></td>
                  <td className="r num">{c.brands_touched}</td>
                  <td className="r num">{c.confirmed} <span className="muted small">{pct(c.touch_to_confirm_rate)}</span></td>
                  <td><Verdict v={c.decision.verdict} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="small muted" style={{ marginBottom: 0 }}>Hover a row for the rule that fired. Full detail in <Link href="/campaigns">Campaigns</Link>.</p>
        </section>
      </div>

      <div className="section grid2">
        <section className="panel">
          <h2>Weekly activity</h2>
          <ActivityChart data={s.trend} />
        </section>
        <section className="panel">
          <h2>Where confirmed value comes from</h2>
          <table>
            <thead><tr><th>Channel</th><th className="r">Brands touched</th><th className="r">Confirmed</th><th className="r">Value</th></tr></thead>
            <tbody>{s.by_channel.map((c: any) => (
              <tr key={c.channel}><td>{label(c.channel)}</td><td className="r num">{c.brands_touched}</td><td className="r num">{c.confirmed}</td><td className="r num">{lakh(c.confirmed_value_inr)}</td></tr>
            ))}</tbody>
          </table>
        </section>
      </div>

      <section className="section">
        <h2>Stale deals worth a push</h2>
        {s.stale_deals.length === 0 ? <p className="muted">No open deal has gone 14 days without a stage change.</p> : (
          <div className="tablewrap"><table>
            <thead><tr><th>Brand</th><th>Stage</th><th>Owner</th><th>Campaign</th><th className="r">Proposed</th><th className="r">Days idle</th></tr></thead>
            <tbody>{s.stale_deals.slice(0, 8).map((o: any) => (
              <tr key={o.opportunity_id}><td>{o.brand_name}</td><td><span className={`chip st st-${o.stage}`}>{label(o.stage)}</span></td><td>{o.owner}</td><td>{o.campaign_name}</td><td className="r num">{inr(o.proposed_value_inr)}</td><td className="r num stale">{o.days_since_change}</td></tr>
            ))}</tbody>
          </table></div>
        )}
      </section>
    </>
  );
}
