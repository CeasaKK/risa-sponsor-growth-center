"use client";
import { useState } from "react";
import { api, useApp, useSnapshot, inr } from "@/components/state";
import { useMeta } from "@/components/useMeta";

export default function DataPage() {
  const meta = useMeta();
  const { data: s } = useSnapshot();
  const { bump, toast } = useApp();
  const [tg, setTg] = useState<any>({});
  const [err, setErr] = useState<string | null>(null);

  const addTarget = async (e: React.FormEvent) => {
    e.preventDefault();
    try { await api("/api/targets", { method: "POST", json: tg }); setTg({}); setErr(null); bump(); toast("New target version saved."); }
    catch (e: any) { setErr(e.message); }
  };
  const reset = async () => {
    if (prompt('This deletes every edit, task and chat and restores the original dataset. Type RESET to continue.') !== "RESET") return;
    await api("/api/reset", { method: "POST", json: { confirm: "RESET" } });
    try { localStorage.removeItem("gc.session"); } catch {}
    bump(); toast("Original dataset restored."); setTimeout(() => location.reload(), 600);
  };

  return (
    <>
      <h1>Data and changes</h1>
      <p className="sub">Where every number comes from, what the data cannot tell you, and an audit trail of edits made in this app.</p>

      <div className="grid2">
        <section className="panel">
          <h2>Targets</h2>
          <table>
            <thead><tr><th>Version</th><th>From</th><th className="r">Qualified goal</th><th className="r">Confirmed goal</th><th className="r">Cash goal</th></tr></thead>
            <tbody>{meta?.targets.map((t: any) => (
              <tr key={t.target_id}><td>{t.target_version}<div className="small muted">{t.source === "source" ? "from dataset" : "added in app"}</div></td><td className="small">{new Date(t.effective_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium" })}</td>
                <td className="r num">{t.qualified_brands_goal}</td><td className="r num">{t.confirmed_partnerships_goal}</td><td className="r num">{t.cash_collected_goal_inr ? inr(t.cash_collected_goal_inr) : "–"}</td></tr>
            ))}</tbody>
          </table>
          <form className="formgrid" style={{ marginTop: 12 }} onSubmit={addTarget}>
            <label className="field">Version name<input value={tg.target_version ?? ""} onChange={(e) => setTg({ ...tg, target_version: e.target.value })} /></label>
            <label className="field">Qualified brands<input required type="number" min={0} value={tg.qualified_brands_goal ?? ""} onChange={(e) => setTg({ ...tg, qualified_brands_goal: e.target.value })} /></label>
            <label className="field">Confirmed partnerships<input required type="number" min={0} value={tg.confirmed_partnerships_goal ?? ""} onChange={(e) => setTg({ ...tg, confirmed_partnerships_goal: e.target.value })} /></label>
            <label className="field">Cash collected goal (₹)<input type="number" min={0} value={tg.cash_collected_goal_inr ?? ""} onChange={(e) => setTg({ ...tg, cash_collected_goal_inr: e.target.value })} /></label>
            <div><button className="btn primary">Save new version</button></div>
          </form>
          {err && <p className="err">{err}</p>}
        </section>

        <section className="panel">
          <h2>Original dataset</h2>
          <p className="small">RISA Sponsorship Growth dataset (fictional CampusFest 2025). Duplicate rows with the same stable ID were import retries and were removed once at load:</p>
          <table>
            <thead><tr><th>Table</th><th className="r">Rows in file</th><th className="r">Unique</th><th className="r">Removed</th></tr></thead>
            <tbody>{meta?.importLog.map((r: any) => (
              <tr key={r.table_name}><td>{r.table_name.replace(/_/g, " ")}</td><td className="r num">{r.raw_rows}</td><td className="r num">{r.unique_rows}</td><td className="r num">{r.duplicates_removed}</td></tr>
            ))}</tbody>
          </table>
          <div className="toolbar" style={{ marginTop: 12 }}>
            <a className="btn" href="/sponsor_dataset_original.xlsx" download>Download original file</a>
            <button className="btn danger" onClick={reset}>Reset to original data</button>
          </div>
        </section>
      </div>

      {s && (
        <div className="section grid2">
          <section className="panel">
            <h2>Definitions</h2>
            <table><tbody>{Object.entries(s.data_notes.definitions).map(([k, v]) => <tr key={k}><td style={{ whiteSpace: "nowrap" }}><strong>{k.replace(/_/g, " ")}</strong></td><td className="small">{String(v)}</td></tr>)}</tbody></table>
          </section>
          <section className="panel">
            <h2>Not in the data</h2>
            <ul className="small" style={{ paddingLeft: 18, margin: 0 }}>{s.data_notes.not_in_source_data.map((x: string) => <li key={x} style={{ marginBottom: 6 }}>{x}</li>)}</ul>
          </section>
        </div>
      )}

      <section className="section">
        <h2>Edits made in this app</h2>
        <div className="tablewrap"><table>
          <thead><tr><th>When (IST)</th><th>Who</th><th>Action</th><th>Item</th><th>Detail</th></tr></thead>
          <tbody>
            {meta?.activity.map((a: any) => (
              <tr key={a.id}><td className="small" style={{ whiteSpace: "nowrap" }}>{new Date(a.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}</td>
                <td>{a.actor}</td><td>{a.action.replace(/_/g, " ")}</td><td>{a.entity}</td>
                <td className="small muted wrap" style={{ maxWidth: 420, wordBreak: "break-word" }}>{JSON.stringify(a.detail)}</td></tr>
            ))}
            {meta && !meta.activity.length && <tr><td colSpan={5} className="muted">No edits yet. The data matches the original file.</td></tr>}
          </tbody>
        </table></div>
      </section>
    </>
  );
}
