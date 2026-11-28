"use client";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend, BarChart, Bar } from "recharts";

const axis = { fontSize: 11, fill: "var(--muted)" };
const fmtDay = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

export function ProgressChart({ data }: { data: any[] }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
        <CartesianGrid stroke="var(--line-2)" vertical={false} />
        <XAxis dataKey="week_ending" tickFormatter={fmtDay} tick={axis} tickLine={false} axisLine={{ stroke: "var(--line)" }} />
        <YAxis tick={axis} tickLine={false} axisLine={false} allowDecimals={false} />
        <Tooltip labelFormatter={(l) => `Week ending ${fmtDay(String(l))}`} contentStyle={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: 8, fontSize: 12 }} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Line type="stepAfter" dataKey="cum_confirmed" name="Confirmed partnerships" stroke="var(--cash)" strokeWidth={2.5} dot={false} isAnimationActive={false} />
        <Line type="stepAfter" dataKey="confirmed_goal" name="Confirmed goal" stroke="var(--cash)" strokeDasharray="4 4" strokeWidth={1.5} dot={false} isAnimationActive={false} />
        <Line type="stepAfter" dataKey="cum_qualified_brands" name="Qualified brands" stroke="var(--ink)" strokeWidth={2.5} dot={false} isAnimationActive={false} />
        <Line type="stepAfter" dataKey="qualified_goal" name="Qualified goal" stroke="var(--ink)" strokeDasharray="4 4" strokeWidth={1.5} dot={false} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function ActivityChart({ data }: { data: any[] }) {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
        <CartesianGrid stroke="var(--line-2)" vertical={false} />
        <XAxis dataKey="week_ending" tickFormatter={fmtDay} tick={axis} tickLine={false} axisLine={{ stroke: "var(--line)" }} />
        <YAxis tick={axis} tickLine={false} axisLine={false} allowDecimals={false} />
        <Tooltip labelFormatter={(l) => `Week ending ${fmtDay(String(l))}`} contentStyle={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: 8, fontSize: 12 }} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="messages_sent" name="Outreach sent" fill="var(--faint)" radius={[2, 2, 0, 0]} isAnimationActive={false} />
        <Bar dataKey="replies" name="Replies" fill="var(--sky)" radius={[2, 2, 0, 0]} isAnimationActive={false} />
        <Bar dataKey="meetings_held" name="Meetings held" fill="var(--ink)" radius={[2, 2, 0, 0]} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}
