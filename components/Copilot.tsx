"use client";
import { useEffect, useRef, useState } from "react";
import { api, useApp } from "./state";

interface Msg { role: "user" | "assistant"; content: string; meta?: any }
interface Action { action_id: number; action_type: string; payload: any; rationale: string; evidence: string; status: string }

const SUGGESTIONS = [
  "Where is the biggest bottleneck in our sponsor funnel?",
  "Which campaigns should we scale, change or stop, and why?",
  "How far are we from the confirmed partnership target, and what would close the gap?",
  "How much cash have we actually collected?",
  "Create follow-up tasks for the biggest stale deals.",
];

/** Minimal, safe markdown: paragraphs, bullets, **bold**. No HTML injection. */
function Rich({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/);
  const inline = (s: string, k: string) => s.split(/(\*\*[^*]+\*\*)/g).map((p, i) => p.startsWith("**") && p.endsWith("**") ? <strong key={k + i}>{p.slice(2, -2)}</strong> : <span key={k + i}>{p}</span>);
  return (
    <>
      {blocks.map((b, bi) => {
        const lines = b.split("\n").filter(Boolean);
        if (lines.length && lines.every((l) => /^\s*([-*•]|\d+\.)\s+/.test(l)))
          return <ul key={bi}>{lines.map((l, li) => <li key={li}>{inline(l.replace(/^\s*([-*•]|\d+\.)\s+/, ""), `${bi}-${li}-`)}</li>)}</ul>;
        return <p key={bi}>{lines.map((l, li) => <span key={li}>{li > 0 && <br />}{/^\s*([-*•])\s+/.test(l) ? "• " : ""}{inline(l.replace(/^\s*[-*•]\s+/, ""), `${bi}-${li}-`)}</span>)}</p>;
      })}
    </>
  );
}

function ActionCard({ a, onDone }: { a: Action; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(a.status);
  const p = a.payload ?? {};
  const decide = async (decision: "confirm" | "reject") => {
    setBusy(true);
    try { const r = await api(`/api/actions/${a.action_id}`, { method: "POST", json: { decision } }); setStatus(r.status); onDone(); }
    finally { setBusy(false); }
  };
  const title = a.action_type === "create_task" ? `Create task: ${p.title}` : a.action_type === "update_task" ? `Update task #${p.task_id} (${p.title})` : `Update campaign: ${p.campaign_name}`;
  const details = a.action_type === "create_task"
    ? [p.owner_name && `Owner ${p.owner_name}`, p.due_date && `due ${p.due_date}`, p.priority && `${p.priority} priority`].filter(Boolean).join(", ")
    : Object.entries(p.changes ?? {}).map(([k, v]) => `${k.replace(/_/g, " ")} → ${v}`).join(", ");
  return (
    <div className={`action-card ${status}`}>
      <strong>{title}</strong>
      {details && <div className="small">{details}</div>}
      <div className="small muted" style={{ marginTop: 4 }}>Why: {a.rationale}</div>
      {a.evidence && <div className="small muted">Evidence: {a.evidence}</div>}
      <div style={{ marginTop: 8, display: "flex", gap: 6, alignItems: "center" }}>
        {status === "pending" ? (
          <>
            <button className="btn sm primary" disabled={busy} onClick={() => decide("confirm")}>Confirm</button>
            <button className="btn sm" disabled={busy} onClick={() => decide("reject")}>Dismiss</button>
          </>
        ) : <span className="small">{status === "confirmed" ? "Confirmed and saved" : "Dismissed"}</span>}
      </div>
    </div>
  );
}

export default function Copilot() {
  const { asOf, bump, toast } = useApp();
  const [open, setOpen] = useState(true);
  const [sid, setSid] = useState("");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [actions, setActions] = useState<Action[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let id = "";
    try { id = localStorage.getItem("gc.session") ?? ""; } catch {}
    if (!id) { id = `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`; try { localStorage.setItem("gc.session", id); } catch {} }
    setSid(id);
    api(`/api/chat?sessionId=${id}`).then((r) => { setMsgs(r.messages ?? []); setActions(r.actions ?? []); }).catch(() => {});
  }, []);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [msgs, busy]);

  const send = async (text: string) => {
    const m = text.trim();
    if (!m || busy) return;
    setInput(""); setError(null); setBusy(true);
    setMsgs((x) => [...x, { role: "user", content: m }]);
    try {
      const r = await api("/api/chat", { method: "POST", json: { message: m, sessionId: sid, asOf } });
      setMsgs((x) => [...x, { role: "assistant", content: r.reply, meta: { toolCalls: r.toolCalls, actionIds: r.actions.map((a: Action) => a.action_id) } }]);
      setActions((x) => [...x, ...r.actions]);
    } catch (e: any) { setError(e.message); }
    finally { setBusy(false); }
  };

  const newChat = () => {
    const id = `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    try { localStorage.setItem("gc.session", id); } catch {}
    setSid(id); setMsgs([]); setActions([]); setError(null);
  };

  if (!open) return (
    <aside className="copilot closed"><button className="btn sm" style={{ margin: 8 }} onClick={() => setOpen(true)} aria-label="Open growth analyst">AI</button></aside>
  );

  return (
    <aside className="copilot" aria-label="AI growth analyst">
      <header>
        <div><strong>Growth analyst</strong><div className="small muted">Answers from live data, snapshot: {asOf}</div></div>
        <div style={{ display: "flex", gap: 6 }}>
          <button className="btn sm" onClick={newChat}>New chat</button>
          <button className="btn sm" onClick={() => setOpen(false)} aria-label="Collapse">Hide</button>
        </div>
      </header>
      <div className="msgs">
        {!msgs.length && (
          <div>
            <p className="small muted" style={{ marginTop: 0 }}>Ask about funnel, campaigns, deals, targets or tasks. Every figure comes from the database through tools; changes you propose wait for your confirmation.</p>
            <div className="suggest">{SUGGESTIONS.map((s) => <button key={s} onClick={() => send(s)}>{s}</button>)}</div>
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={`msg ${m.role}`}>
            {m.role === "assistant" ? <Rich text={m.content} /> : m.content}
            {m.role === "assistant" && m.meta?.toolCalls?.length > 0 && (
              <div className="trace">Checked: {[...new Set(m.meta.toolCalls.map((t: any) => t.name.replace(/_/g, " ")))].join(", ")}</div>
            )}
            {m.role === "assistant" && (m.meta?.actionIds ?? []).map((id: number) => {
              const a = actions.find((x) => x.action_id === id);
              return a ? <ActionCard key={id} a={a} onDone={() => { bump(); toast("Saved. Analytics refreshed."); }} /> : null;
            })}
          </div>
        ))}
        {busy && <div className="typing">Analysing the data…</div>}
        {error && <div className="err">{error}</div>}
        <div ref={end} />
      </div>
      <form className="composer" onSubmit={(e) => { e.preventDefault(); send(input); }}>
        <textarea value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask the growth analyst…" aria-label="Message"
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }} />
        <button className="btn primary" disabled={busy || !input.trim()}>Send</button>
      </form>
    </aside>
  );
}
