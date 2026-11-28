"use client";
import { useEffect, useState } from "react";
import { api, useApp } from "@/components/state";
import { useMeta } from "@/components/useMeta";

const STATUSES = ["todo", "doing", "blocked", "done"];
const today = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);

export default function Tasks() {
  const meta = useMeta();
  const { version, bump, toast } = useApp();
  const [tasks, setTasks] = useState<any[] | null>(null);
  const [form, setForm] = useState<any>({ priority: "medium" });
  const [err, setErr] = useState<string | null>(null);
  const [show, setShow] = useState("open");

  useEffect(() => { api("/api/tasks").then((r) => setTasks(r.tasks)).catch((e) => setErr(e.message)); }, [version]);

  const patch = async (id: number, body: any) => {
    try { await api(`/api/tasks/${id}`, { method: "PATCH", json: body }); bump(); } catch (e: any) { toast(e.message); }
  };
  const remove = async (id: number) => { if (!confirm("Delete this task?")) return; await api(`/api/tasks/${id}`, { method: "DELETE" }); bump(); toast("Task deleted."); };
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    try { await api("/api/tasks", { method: "POST", json: form }); setForm({ priority: "medium" }); setErr(null); bump(); toast("Task added."); }
    catch (e: any) { setErr(e.message); }
  };
  const campName = (id: string) => meta?.campaigns.find((c: any) => c.sponsor_campaign_id === id)?.campaign_name;
  const list = (tasks ?? []).filter((t) => show === "all" || (show === "open" ? t.status !== "done" : t.status === show));
  const overdue = (tasks ?? []).filter((t) => t.status !== "done" && t.due_date && t.due_date < today()).length;

  return (
    <>
      <h1>Tasks</h1>
      <p className="sub">Owners, deadlines and status for the plan. Tasks the analyst proposes land here only after you confirm them.{overdue > 0 && <strong> {overdue} open task{overdue > 1 ? "s are" : " is"} past due.</strong>}</p>

      <section className="panel">
        <h2>Add a task</h2>
        <form className="formgrid" onSubmit={create}>
          <label className="field" style={{ gridColumn: "span 2" }}>Task<input required value={form.title ?? ""} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
          <label className="field">Owner<select value={form.owner_name ?? ""} onChange={(e) => setForm({ ...form, owner_name: e.target.value })}>
            <option value="">Unassigned</option>{meta?.team.map((t: any) => <option key={t.owner_id}>{t.owner_name}</option>)}</select></label>
          <label className="field">Due<input type="date" value={form.due_date ?? ""} onChange={(e) => setForm({ ...form, due_date: e.target.value })} /></label>
          <label className="field">Priority<select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>{["high", "medium", "low"].map((p) => <option key={p}>{p}</option>)}</select></label>
          <label className="field">Campaign<select value={form.sponsor_campaign_id ?? ""} onChange={(e) => setForm({ ...form, sponsor_campaign_id: e.target.value })}>
            <option value="">None</option>{meta?.campaigns.map((c: any) => <option key={c.sponsor_campaign_id} value={c.sponsor_campaign_id}>{c.campaign_name}</option>)}</select></label>
          <div><button className="btn primary">Add task</button></div>
        </form>
        {err && <p className="err">{err}</p>}
      </section>

      <div className="toolbar section">
        {["open", "todo", "doing", "blocked", "done", "all"].map((s) => (
          <button key={s} className={`btn sm ${show === s ? "primary" : ""}`} onClick={() => setShow(s)}>{s === "open" ? "Not done" : s}</button>
        ))}
      </div>
      <div className="tablewrap">
        <table>
          <thead><tr><th>Task</th><th>Owner</th><th>Due</th><th>Priority</th><th>Status</th><th>Linked to</th><th></th></tr></thead>
          <tbody>
            {list.map((t) => {
              const late = t.status !== "done" && t.due_date && t.due_date < today();
              return (
                <tr key={t.task_id}>
                  <td className="wrap" style={{ minWidth: 280, maxWidth: 380 }}><strong>{t.title}</strong>{t.description && <div className="small muted">{t.description}</div>}
                    {t.created_by === "copilot" && <div className="small" style={{ color: "var(--sky)" }}>Proposed by the analyst{t.source_insight ? `: ${t.source_insight}` : ""}</div>}</td>
                  <td><select aria-label="Owner" value={t.owner_name ?? ""} onChange={(e) => patch(t.task_id, { owner_name: e.target.value })}>
                    <option value="">Unassigned</option>{meta?.team.map((m: any) => <option key={m.owner_id}>{m.owner_name}</option>)}</select></td>
                  <td><input aria-label="Due date" type="date" value={t.due_date ?? ""} onChange={(e) => patch(t.task_id, { due_date: e.target.value })} className={late ? "stale" : ""} />{late && <div className="small stale">overdue</div>}</td>
                  <td>{t.priority}</td>
                  <td><select aria-label="Status" value={t.status} onChange={(e) => patch(t.task_id, { status: e.target.value })}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></td>
                  <td className="small">{campName(t.sponsor_campaign_id) ?? ""}{t.opportunity_id ? ` ${t.opportunity_id}` : ""}</td>
                  <td><button className="btn sm danger" onClick={() => remove(t.task_id)}>Delete</button></td>
                </tr>
              );
            })}
            {tasks && !list.length && <tr><td colSpan={7} className="muted">No tasks in this view.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
