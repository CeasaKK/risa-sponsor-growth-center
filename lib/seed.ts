import fs from "node:fs";
import path from "node:path";
import type { Db } from "./db";

type Rec = Record<string, any>;

export function loadSource(): Record<string, Rec[]> {
  const p = path.join(process.cwd(), "data", "sponsor_source.json");
  return JSON.parse(fs.readFileSync(p, "utf8"));
}

function dedup(rows: Rec[], key: string) {
  const seen = new Map<string, Rec>();
  for (const r of rows) if (!seen.has(r[key])) seen.set(r[key], r);
  return { rows: [...seen.values()], removed: rows.length - seen.size };
}

async function insertMany(db: Db, table: string, cols: string[], rows: unknown[][], conflict = "ON CONFLICT DO NOTHING") {
  const chunk = 150;
  for (let i = 0; i < rows.length; i += chunk) {
    const part = rows.slice(i, i + chunk);
    const params: unknown[] = [];
    const values = part
      .map((r) => `(${r.map((v) => { params.push(v === undefined ? null : v); return `$${params.length}`; }).join(",")})`)
      .join(",");
    await db.query(`INSERT INTO ${table} (${cols.join(",")}) VALUES ${values} ${conflict}`, params);
  }
}

/** Plan campaigns for the next edition (Slide 2). Clearly marked source='plan'; they carry no historical activity. */
export const PLAN_CAMPAIGNS = [
  { id: "SC-P1", name: "Warm Intro Engine (alumni + past sponsors)", channel: "introduction", owner: "T01", budget: 40000,
    objective: "Turn every past sponsor and alumni founder into 1-2 qualified introductions", audience: "Past sponsors, alumni founders, faculty network" },
  { id: "SC-P2", name: "Creator & Community Referral Bounty", channel: "introduction", owner: "T05", budget: 150000,
    objective: "Pay creators and community leads a success fee for referred brands that sign", audience: "Bengaluru creators, campus ambassadors, community partners" },
  { id: "SC-P3", name: "Category-Exclusive Anchor Packages", channel: "introduction", owner: "T01", budget: 60000,
    objective: "Sign 1-3 title / powered-by partners at 8-12 lakh each via founder and VC intros", audience: "Top funded Bengaluru consumer, fintech and mobility brands" },
  { id: "SC-P4", name: "Inbound Partner Page + Ecosystem Events", channel: "web_inbound", owner: "T03", budget: 80000,
    objective: "Generate qualified inbound partner forms from Bengaluru startup and D2C events", audience: "Brand marketers attending D2C, startup and creator meetups" },
  { id: "SC-P5", name: "Signal-based Outbound Test", channel: "email", owner: "T02", budget: 15000,
    objective: "Small test: outreach only to brands with a fresh trigger (funding, launch, Bengaluru expansion)", audience: "ICP brands with a recent public trigger event" },
];

export const TEAM: Record<string, string> = { T01: "Riya Kapoor", T02: "Kabir Shah", T03: "Meera Iyer", T05: "Nisha Rao" };

export async function seedDatabase(db: Db) {
  const s = loadSource();
  const log: [string, number, number, number][] = [];

  // team
  const team = new Map<string, string>(Object.entries(TEAM));
  for (const t of ["brands", "campaigns", "opportunity_history"]) for (const r of s[t]) if (r.owner_id) team.set(r.owner_id, r.owner_name);
  await insertMany(db, "team", ["owner_id", "owner_name"], [...team.entries()].map(([k, v]) => [k, v]));

  const ev = s.event[0];
  await insertMany(db, "event", ["event_name", "history_start", "history_end", "event_starts_at", "event_ends_at", "timezone", "currency"],
    [[ev.event_name, String(ev.history_start).slice(0, 10), String(ev.history_end).slice(0, 10), ev.event_starts_at, ev.event_ends_at, ev.timezone, ev.currency]]);

  await insertMany(db, "targets", ["target_id", "effective_at", "qualified_brands_goal", "confirmed_partnerships_goal", "target_version", "source"],
    s.targets.map((t, i) => [`TG${i + 1}`, t.effective_at, t.qualified_brands_goal, t.confirmed_partnerships_goal, t.target_version, "source"]));

  const tables: [string, string, string, string[], (r: Rec) => unknown[]][] = [
    ["brands", "brands", "brand_id", ["brand_id", "brand_name", "industry", "owner_id", "created_at"],
      (r) => [r.brand_id, r.brand_name, r.industry, r.owner_id, r.created_at]],
    ["contacts", "contacts", "contact_id", ["contact_id", "contact_name", "job_title", "brand_id", "created_at"],
      (r) => [r.contact_id, r.contact_name, r.job_title, r.brand_id, r.created_at]],
    ["campaigns", "campaigns", "sponsor_campaign_id",
      ["sponsor_campaign_id", "campaign_name", "channel", "objective", "audience", "owner_id", "planned_start_at", "planned_end_at", "created_at", "status"],
      (r) => [r.sponsor_campaign_id, r.campaign_name, r.channel, r.objective, r.audience, r.owner_id, r.planned_start_at, r.planned_end_at, r.created_at, "completed"]],
    ["interactions", "interactions", "interaction_id",
      ["interaction_id", "attempt_id", "origin_interaction_id", "brand_id", "contact_id", "sponsor_campaign_id", "owner_id", "channel", "event_type", "outcome", "summary", "occurred_at"],
      (r) => [r.interaction_id, r.attempt_id, r.origin_interaction_id, r.brand_id, r.contact_id, r.sponsor_campaign_id, r.owner_id, r.channel, r.event_type, r.outcome, r.summary, r.occurred_at]],
    ["qualification_history", "qualification_history", "history_id",
      ["history_id", "brand_id", "qualification_status", "reason", "sponsor_campaign_id", "effective_at"],
      (r) => [r.history_id, r.brand_id, r.qualification_status, r.reason, r.sponsor_campaign_id, r.effective_at]],
    ["opportunities", "opportunities", "opportunity_id",
      ["opportunity_id", "opportunity_name", "brand_id", "primary_contact_id", "sponsor_campaign_id", "support_type", "created_at"],
      (r) => [r.opportunity_id, r.opportunity_name, r.brand_id, r.primary_contact_id, r.sponsor_campaign_id, r.support_type, r.created_at]],
    ["opportunity_history", "opportunity_history", "history_id",
      ["history_id", "opportunity_id", "stage", "proposed_value_inr", "confirmed_value_inr", "owner_id", "effective_at"],
      (r) => [r.history_id, r.opportunity_id, r.stage, r.proposed_value_inr ?? null, r.confirmed_value_inr ?? 0, r.owner_id, r.effective_at]],
    ["activations", "activations", "activation_id",
      ["activation_id", "brand_id", "opportunity_id", "attendee_campaign_id", "attendee_campaign_name", "activation_note", "linked_at"],
      (r) => [r.activation_id, r.brand_id, r.opportunity_id, r.attendee_campaign_id, r.attendee_campaign_name, r.activation_note, r.linked_at]],
  ];
  for (const [src, table, key, cols, map] of tables) {
    const d = dedup(s[src], key);
    await insertMany(db, table, cols, d.rows.map(map));
    log.push([table, s[src].length, d.rows.length, d.removed]);
  }
  await insertMany(db, "import_log", ["table_name", "raw_rows", "unique_rows", "duplicates_removed"], log, "ON CONFLICT (table_name) DO NOTHING");

  // Plan campaigns for the next edition (not source data)
  await insertMany(db, "campaigns",
    ["sponsor_campaign_id", "campaign_name", "channel", "objective", "audience", "owner_id", "planned_start_at", "planned_end_at", "created_at", "status", "budget_inr", "spent_inr", "source", "notes"],
    PLAN_CAMPAIGNS.map((p) => [p.id, p.name, p.channel, p.objective, p.audience, p.owner, "2027-01-11T09:00:00+05:30", "2027-03-26T18:00:00+05:30",
      new Date().toISOString(), "planned", p.budget, 0, "plan", "Next-edition plan from the strategy deck (assumption, not source data)."]));

  const tasks: unknown[][] = [
    ["Ask all 24 confirmed 2025 partners for 1-2 warm intros each", "Past sponsors converted 100% of warm intros last edition. Send personal asks with a one-line intro template.", "Riya Kapoor", "2027-01-15", "todo", "high", "SC-P1", null],
    ["Draft creator referral bounty terms (5% success fee, cap 10k)", "Creator referrals: 19 brands -> 9 confirmed in 2025. Formalise the incentive.", "Nisha Rao", "2027-01-13", "todo", "high", "SC-P2", null],
    ["Build anchor package deck: title + 3 category-exclusive slots", "No deal above 2 lakh last edition; anchors are the main lever for the stretch target.", "Riya Kapoor", "2027-01-20", "todo", "high", "SC-P3", null],
    ["Launch partner page with audience data and past sponsor logos", "Inbound form converted 7 of 17 brands to confirmed partners.", "Meera Iyer", "2027-01-18", "doing", "medium", "SC-P4", null],
    ["Stop bulk cold email; keep only trigger-based list of 80 brands", "Cold email: 91 brands touched, 0 confirmed. Cap effort at 10% of SDR time.", "Kabir Shah", "2027-01-12", "todo", "medium", "SC-P5", null],
    ["Agree 50% advance-on-signing payment terms with finance", "Primary KPI is cash collected before the festival; confirmed value is not cash.", "Nisha Rao", "2027-01-10", "todo", "high", null, null],
  ];
  // guard so two concurrent cold starts cannot both insert the starter tasks
  const claim = await db.query("INSERT INTO meta (key, value) VALUES ('tasks_seeded', 'yes') ON CONFLICT (key) DO NOTHING RETURNING key");
  if (claim.rows.length)
    await insertMany(db, "tasks", ["title", "description", "owner_name", "due_date", "status", "priority", "sponsor_campaign_id", "opportunity_id", "created_by"],
      tasks.map((t) => [...t, "seed"]), "");

  await db.query("INSERT INTO meta (key, value) VALUES ('seeded', $1) ON CONFLICT (key) DO NOTHING", [new Date().toISOString()]);
}

export async function resetDatabase(db: Db) {
  const tables = ["meta", "event", "targets", "team", "brands", "contacts", "campaigns", "interactions", "qualification_history",
    "opportunities", "opportunity_history", "activations", "payments", "tasks", "pending_actions", "chat_messages", "import_log", "activity_log"];
  for (const t of tables) await db.exec(`DROP TABLE IF EXISTS ${t} CASCADE`);
}
