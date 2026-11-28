"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AppProvider, useApp } from "./state";
import Copilot from "./Copilot";

const NAV = [
  { href: "/", label: "Overview" },
  { href: "/campaigns", label: "Campaigns" },
  { href: "/pipeline", label: "Pipeline" },
  { href: "/tasks", label: "Tasks" },
  { href: "/data", label: "Data & changes" },
];

// Week-ending Sundays across the dataset window (15 Jan to 20 Apr 2025)
const WEEKS: string[] = (() => {
  const out: string[] = [];
  for (let d = Date.UTC(2025, 0, 19); d <= Date.UTC(2025, 3, 20); d += 7 * 86400000) out.push(new Date(d).toISOString().slice(0, 10));
  return out;
})();
const short = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

function DateBar() {
  const { asOf, setAsOf } = useApp();
  return (
    <div className="datebar">
      <span className="label">Snapshot</span>
      <div className="weeks" role="group" aria-label="Snapshot date">
        {WEEKS.map((w) => (
          <button key={w} aria-pressed={asOf === w} onClick={() => setAsOf(w)} title={`End of ${w} (IST)`}>{short(w)}</button>
        ))}
        <button aria-pressed={asOf === "latest"} onClick={() => setAsOf("latest")} title="All data including edits made in this app">Latest</button>
      </div>
      <input type="date" aria-label="Pick any snapshot date" value={asOf === "latest" ? "" : asOf} min="2025-01-15" onChange={(e) => e.target.value && setAsOf(e.target.value)} />
      <span className="small muted">{asOf === "latest" ? "All records, including app edits" : `As of end of ${asOf}, IST`}</span>
    </div>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  return (
    <div className="app">
      <aside className="rail">
        <div className="brand-mark">Sponsor Growth Center<small>CampusFest, Bengaluru edition</small></div>
        <nav aria-label="Main">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} aria-current={path === n.href ? "page" : undefined}>{n.label}</Link>
          ))}
        </nav>
        <div className="foot">Built by Aryan Malhotra for the RISA Labs Growth APM assignment. Source: RISA sponsorship dataset (fictional).</div>
      </aside>
      <div className="main">
        <DateBar />
        <main className="content">{children}</main>
      </div>
      <Copilot />
    </div>
  );
}

export default function Shell({ children }: { children: React.ReactNode }) {
  return <AppProvider><Frame>{children}</Frame></AppProvider>;
}
