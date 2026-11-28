/**
 * Tools the AI copilot can call. Every tool reads live database state through lib/analytics, so answers change
 * when the data changes. Write access is limited to propose_action, which only creates a PENDING action;
 * a human must press Confirm in the UI before anything is written.
 */
import { q, logActivity } from "./db";
import { loadData, snapshot, trend, cutoffFor, OPEN_STAGES, STAGES, RULES, STALE_DAYS, iso, type Data } from "./analytics";

type Json = Record<string, any>;
export interface ToolCtx { uiAsOf: string; sessionId: string }

const asOfParam = { type: "string", description: 'YYYY-MM-DD (end of day IST) or "latest". Omit = UI date.' };

export const TOOL_DECLARATIONS = [
  { name: "get_overview", description: "Headline KPIs, target attainment and gaps, cash vs confirmed value, pipeline, stale deals.",
    parametersJsonSchema: { type: "object", properties: { as_of: asOfParam } } },
  { name: "get_funnel", description: "Funnel counts (brands touched to confirmed), optionally by campaign, channel, owner or industry.",
    parametersJsonSchema: { type: "object", properties: { as_of: asOfParam, group_by: { type: "string", enum: ["none", "campaign", "channel", "owner", "industry"] } } } },
  { name: "get_campaign_performance", description: "Campaign metrics, rates and SCALE/CHANGE/STOP verdict. All campaigns as a compact table, or full detail for one.",
    parametersJsonSchema: { type: "object", properties: { as_of: asOfParam, campaign: { type: "string", description: "name or ID" } } } },
  { name: "list_opportunities", description: "Deals with stage, owner, campaign, values, cash received, days idle, stale flag, win probability.",
    parametersJsonSchema: { type: "object", properties: {
      as_of: asOfParam, stage: { type: "string", enum: [...STAGES] }, campaign: { type: "string" }, owner: { type: "string" }, industry: { type: "string" },
      only_open: { type: "boolean" }, only_stale: { type: "boolean" },
      sort_by: { type: "string", enum: ["proposed_value", "confirmed_value", "days_since_change", "created_at"] }, limit: { type: "integer" } } } },
  { name: "get_entity", description: "Find a brand, deal, contact, campaign or team member by name/ID; details and dated timeline.",
    parametersJsonSchema: { type: "object", properties: { query: { type: "string" }, as_of: asOfParam }, required: ["query"] } },
  { name: "get_trend", description: "Weekly series: outreach, replies, meetings, cumulative qualified/confirmed vs target, pipeline.",
    parametersJsonSchema: { type: "object", properties: { as_of: asOfParam } } },
  { name: "compare_snapshots", description: "KPI and per-campaign changes between two dates.",
    parametersJsonSchema: { type: "object", properties: { from_date: { type: "string" }, to_date: { type: "string" } }, required: ["from_date", "to_date"] } },
  { name: "list_tasks", description: "Execution tasks with owner, due date, status, priority, links.",
    parametersJsonSchema: { type: "object", properties: { status: { type: "string", enum: ["todo", "doing", "blocked", "done", "open"] }, owner: { type: "string" }, campaign: { type: "string" }, overdue_only: { type: "boolean" } } } },
  { name: "get_recent_changes", description: "Edits made in the app since the original data was loaded.",
    parametersJsonSchema: { type: "object", properties: { limit: { type: "integer" } } } },
  { name: "get_data_coverage", description: "What the data lacks (spend, cash receipts, loss reasons, causality), definitions, rules. Use before answering about those.",
    parametersJsonSchema: { type: "object", properties: {} } },
  { name: "calculate", description: "Exact arithmetic (+ - * / % ^ and parentheses). Use for every derived number.",
    parametersJsonSchema: { type: "object", properties: { expression: { type: "string" } }, required: ["expression"] } },
  { name: "propose_action", description: "Propose one or more changes (create_task / update_task / update_campaign) in ONE call via the actions list. Each becomes a card saved only after the user presses Confirm.",
    parametersJsonSchema: { type: "object", properties: { actions: { type: "array", minItems: 1, maxItems: 3, items: { type: "object", properties: {
      action_type: { type: "string", enum: ["create_task", "update_task", "update_campaign"] },
      title: { type: "string" }, description: { type: "string" }, owner_name: { type: "string" }, due_date: { type: "string" },
      priority: { type: "string", enum: ["high", "medium", "low"] }, campaign: { type: "string" }, opportunity_id: { type: "string" },
      task_id: { type: "integer" }, status: { type: "string", description: "task: todo|doing|blocked|done; campaign: planned|active|paused|stopped|completed" },
      budget_inr: { type: "integer" }, rationale: { type: "string" }, evidence: { type: "string", description: "numbers from tool results" } },
      required: ["action_type", "rationale", "evidence"] } } }, required: ["actions"] } },
];

const norm = (s: any) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

function findCampaign(d: Data, query?: string) {
  if (!query) return null;
  const n = norm(query);
  return (
    d.campaigns.find((c) => norm(c.sponsor_campaign_id) === n || norm(c.campaign_name) === n) ??
    d.campaigns.find((c) => norm(c.campaign_name).includes(n) || n.includes(norm(c.campaign_name))) ??
    null
  );
}

export async function runTool(name: string, args: Json, ctx: ToolCtx): Promise<Json> {
  const asOf = (args.as_of as string) || ctx.uiAsOf || "latest";
  if (asOf !== "latest") cutoffFor(asOf); // validates format, throws a readable error
  switch (name) {
    case "get_overview": {
      const s = snapshot(await loadData(), asOf);
      return {
        as_of: s.as_of, reference_time: s.reference_time, event: { name: s.event.event_name, starts: iso(s.event.event_starts_at), ends: iso(s.event.event_ends_at), data_window: `${s.event.history_start} to ${s.event.history_end}` },
        targets: s.targets, kpis: s.kpis, qualification_mix: s.qualification_mix, stage_mix: s.stage_mix,
        stale_deals_top5: { columns: OPP_COLS, rows: s.stale_deals.slice(0, 5).map(oppRow) },
        note: "Confirmed value is a reported deal value, not cash. cash_collected_inr counts only payments logged in the app.",
      };
    }
    case "get_funnel": {
      const s = snapshot(await loadData(), asOf);
      const g = args.group_by ?? "none";
      if (g === "none") return { as_of: s.as_of, funnel: s.funnel, definitions: s.data_notes.definitions };
      if (g === "campaign")
        return { as_of: s.as_of, by_campaign: s.campaigns.map((c) => ({ campaign: c.campaign_name, id: c.sponsor_campaign_id, channel: c.channel, status: c.status, brands_touched: c.brands_touched, brands_responded: c.brands_responded, brands_met: c.brands_met, qualified_brands: c.qualified_brands, opportunities: c.opportunities, proposals_reached: c.proposals_reached, confirmed: c.confirmed, confirmed_value_inr: c.confirmed_value_inr })) };
      return { as_of: s.as_of, [`by_${g}`]: g === "owner" ? s.by_owner : g === "industry" ? s.by_industry : s.by_channel,
        note: g === "owner" ? "Owner = latest opportunity owner (opportunity-level metrics only)." : undefined };
    }
    case "get_campaign_performance": {
      const d = await loadData();
      const s = snapshot(d, asOf);
      if (args.campaign) {
        const c = findCampaign(d, args.campaign);
        if (!c) return { error: `No campaign matches "${args.campaign}".`, campaigns: d.campaigns.map((x) => x.campaign_name) };
        return { as_of: s.as_of, campaign: s.campaigns.find((x) => x.sponsor_campaign_id === c.sponsor_campaign_id), rules: RULES };
      }
      const cols = ["id", "campaign", "channel", "status", "source", "brands_touched", "brands_responded", "brands_met", "qualified", "opps", "proposals", "confirmed", "confirmed_value_inr", "lost_or_withdrawn", "open_pipeline_inr", "stale_open", "meeting_rate", "touch_to_confirm", "budget_inr", "spent_inr", "verdict", "reason"];
      const r2 = (v: number | null) => (v == null ? null : +v.toFixed(3));
      return { as_of: s.as_of, columns: cols, rows: s.campaigns.map((c) => [c.sponsor_campaign_id, c.campaign_name, c.channel, c.status, c.source, c.brands_touched, c.brands_responded, c.brands_met, c.qualified_brands, c.opportunities, c.proposals_reached, c.confirmed, c.confirmed_value_inr, c.lost + c.withdrawn, c.open_pipeline_inr, c.stale_open_deals, r2(c.meeting_rate), r2(c.touch_to_confirm_rate), c.budget_inr, c.spent_inr, c.decision.verdict, c.decision.reason]),
        rules: RULES, note: "Call again with campaign=<name> for full detail (replies by class, attempts, win rate)." };
    }
    case "list_opportunities": {
      const d = await loadData();
      const s = snapshot(d, asOf);
      let rows = s.opportunities as any[];
      if (args.stage) rows = rows.filter((r) => r.stage === args.stage);
      if (args.only_open) rows = rows.filter((r) => OPEN_STAGES.includes(r.stage));
      if (args.only_stale) rows = rows.filter((r) => r.stale);
      if (args.campaign) { const c = findCampaign(d, args.campaign); rows = rows.filter((r) => r.sponsor_campaign_id === c?.sponsor_campaign_id); }
      if (args.owner) rows = rows.filter((r) => norm(r.owner).includes(norm(args.owner)));
      if (args.industry) rows = rows.filter((r) => norm(r.industry).includes(norm(args.industry)));
      const key = { proposed_value: "proposed_value_inr", confirmed_value: "confirmed_value_inr", days_since_change: "days_since_change", created_at: "created_at" }[args.sort_by as string] ?? "proposed_value_inr";
      rows = [...rows].sort((a, b) => (b[key] > a[key] ? 1 : b[key] < a[key] ? -1 : 0));
      const limit = Math.min(Number(args.limit) || 15, 40);
      return {
        as_of: s.as_of, matched: rows.length, shown: Math.min(rows.length, limit),
        total_proposed_value_inr: rows.reduce((t, r) => t + (r.proposed_value_inr ?? 0), 0),
        total_confirmed_value_inr: rows.reduce((t, r) => t + (r.confirmed_value_inr ?? 0), 0),
        columns: OPP_COLS, rows: rows.slice(0, limit).map(oppRow),
      };
    }
    case "get_entity":
      return entity(await loadData(), String(args.query ?? ""), asOf);
    case "get_trend":
      return { as_of: asOf, weeks: trend(await loadData(), asOf) };
    case "compare_snapshots": {
      const d = await loadData();
      const a = snapshot(d, args.from_date), b = snapshot(d, args.to_date);
      const delta: Json = {};
      for (const k of Object.keys(b.kpis)) delta[k] = { from: (a.kpis as any)[k], to: (b.kpis as any)[k], change: +((b.kpis as any)[k] - (a.kpis as any)[k]).toFixed(2) };
      return {
        from: a.as_of, to: b.as_of, kpi_changes: delta,
        targets: { from: a.targets?.version, to: b.targets?.version },
        campaign_changes: b.campaigns.map((c) => {
          const o = a.campaigns.find((x) => x.sponsor_campaign_id === c.sponsor_campaign_id)!;
          return { campaign: c.campaign_name, brands_touched: [o.brands_touched, c.brands_touched], meetings_held: [o.meetings_held, c.meetings_held], qualified: [o.qualified_brands, c.qualified_brands], confirmed: [o.confirmed, c.confirmed], confirmed_value_inr: [o.confirmed_value_inr, c.confirmed_value_inr], verdict: [o.decision.verdict, c.decision.verdict] };
        }),
      };
    }
    case "list_tasks": {
      const d = await loadData();
      let rows = d.tasks.map((t) => ({ ...t, campaign_name: d.campaignById.get(t.sponsor_campaign_id)?.campaign_name ?? null }));
      if (args.status === "open") rows = rows.filter((t) => t.status !== "done");
      else if (args.status) rows = rows.filter((t) => t.status === args.status);
      if (args.owner) rows = rows.filter((t) => norm(t.owner_name).includes(norm(args.owner)));
      if (args.campaign) { const c = findCampaign(d, args.campaign); rows = rows.filter((t) => t.sponsor_campaign_id === c?.sponsor_campaign_id); }
      const today = new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
      if (args.overdue_only) rows = rows.filter((t) => t.status !== "done" && t.due_date && t.due_date < today);
      return { today_ist: today, count: rows.length, tasks: rows.map((t) => ({ task_id: t.task_id, title: t.title, owner: t.owner_name, due_date: t.due_date, status: t.status, priority: t.priority, campaign: t.campaign_name, opportunity_id: t.opportunity_id, created_by: t.created_by })) };
    }
    case "get_recent_changes": {
      const rows = await q("SELECT at, actor, action, entity, detail FROM activity_log ORDER BY id DESC LIMIT $1", [Math.min(Number(args.limit) || 20, 50)]);
      return { count: rows.length, changes: rows.map((r) => ({ ...r, at: iso(new Date(r.at).getTime()) })), note: rows.length ? undefined : "No edits since the original dataset was loaded." };
    }
    case "get_data_coverage": {
      const d = await loadData();
      const s = snapshot(d, "latest");
      return {
        dataset: "RISA Sponsorship Growth dataset (fictional CampusFest 2025, 12-13 Apr 2025; records 15 Jan-20 Apr 2025)",
        tables: { brands: d.brands.length, contacts: d.contacts.length, campaigns: d.campaigns.length, interactions: d.interactions.length, qualification_versions: d.qual.length, opportunities: d.opps.length, opportunity_versions: d.oppHist.length, activations: d.activations.length, payments_logged: d.payments.length, tasks: d.tasks.length },
        import_dedup: d.importLog, ...s.data_notes, decision_rules: RULES, stale_days: STALE_DAYS,
        plan_campaigns: d.campaigns.filter((c) => c.source === "plan").map((c) => c.campaign_name),
      };
    }
    case "calculate":
      try { return { expression: args.expression, result: calc(String(args.expression)) }; }
      catch (e: any) { return { error: e.message }; }
    case "propose_action": {
      // accepts {actions:[...]} (preferred) or a single flat action (older callers)
      const list: Json[] = Array.isArray(args.actions) ? args.actions.slice(0, 3) : [args];
      const results = [];
      for (const a of list) results.push(await proposeAction(a, ctx));
      const ok = results.filter((r) => !r.error);
      return {
        status: ok.length ? "PENDING_USER_CONFIRMATION" : "FAILED",
        action_id: ok[0]?.action_id, action_ids: ok.map((r) => r.action_id), proposals: results,
        instruction: "Describe exactly these cards (and any errors). Do not say they are done; the user must press Confirm.",
      };
    }
    default:
      return { error: `Unknown tool ${name}` };
  }
}

const OPP_COLS = ["id", "brand", "stage", "owner", "campaign", "type", "proposed_inr", "confirmed_inr", "cash_received_inr", "days_idle", "stale", "win_prob"];
function oppRow(r: any) {
  return [r.opportunity_id, r.brand_name, r.stage, r.owner, r.campaign_name, r.support_type, r.proposed_value_inr, r.confirmed_value_inr, r.cash_received_inr, r.days_since_change, !!r.stale, r.win_probability ?? null];
}

function slimOpp(r: any) {
  return { id: r.opportunity_id, brand: r.brand_name, stage: r.stage, owner: r.owner, campaign: r.campaign_name, channel: r.channel, support_type: r.support_type, proposed_value_inr: r.proposed_value_inr, confirmed_value_inr: r.confirmed_value_inr, cash_received_inr: r.cash_received_inr, last_stage_change: r.last_stage_change, days_since_change: r.days_since_change, stale: r.stale, win_probability: r.win_probability, win_probability_basis: r.win_probability_basis };
}

function entity(d: Data, query: string, asOf: string) {
  const cutoff = cutoffFor(asOf);
  const ok = (ts: number) => cutoff == null || ts <= cutoff;
  const n = norm(query);
  if (!n) return { error: "Empty query" };
  const exact = (s: any) => norm(s) === n;
  const part = (s: any) => norm(s).includes(n);

  const camp = findCampaign(d, query);
  const brands = d.brands.filter((b) => exact(b.brand_id) || exact(b.brand_name));
  const brandMatches = brands.length ? brands : d.brands.filter((b) => part(b.brand_name));
  const oppMatch = d.opps.find((o) => exact(o.opportunity_id) || exact(o.opportunity_name));
  const contacts = d.contacts.filter((c) => exact(c.contact_id) || exact(c.contact_name) || (!exact(c.contact_name) && part(c.contact_name) && n.length > 3));
  const owner = Object.entries(d.team).find(([id, nm]) => exact(id) || exact(nm) || part(nm));

  const s = snapshot(d, asOf);
  if (oppMatch || (brandMatches.length === 1 && !camp)) {
    const b = oppMatch ? d.brandById.get(oppMatch.brand_id) : brandMatches[0];
    return { type: "brand", as_of: s.as_of, ...brandDetail(d, s, b.brand_id, ok) };
  }
  if (camp && brandMatches.length === 0) return { type: "campaign", as_of: s.as_of, campaign: s.campaigns.find((c) => c.sponsor_campaign_id === camp.sponsor_campaign_id), definition: { objective: camp.objective, audience: camp.audience, planned_start: iso(camp.planned_start_at), planned_end: iso(camp.planned_end_at), notes: camp.notes } };
  if (contacts.length && contacts.length <= 3 && brandMatches.length === 0)
    return { type: "contact", as_of: s.as_of, contacts: contacts.map((c) => ({ contact_id: c.contact_id, name: c.contact_name, title: c.job_title, brand: d.brandById.get(c.brand_id)?.brand_name, brand_id: c.brand_id, interactions: d.interactions.filter((i) => i.contact_id === c.contact_id && ok(i.occurred_at)).sort((a, b) => a.occurred_at - b.occurred_at).map(slimInt) })), note: contacts.length > 1 ? "Several people share this name; they are different contact_ids." : undefined };
  if (owner && brandMatches.length === 0)
    return { type: "team_member", as_of: s.as_of, owner_id: owner[0], name: owner[1], opportunities: s.by_owner.find((o: any) => o.owner === owner[1]) ?? null, campaigns_owned: s.campaigns.filter((c) => c.owner === owner[1]).map((c) => c.campaign_name), brands_owned: d.brands.filter((b) => b.owner_id === owner[0]).length, open_tasks: d.tasks.filter((t) => t.owner_name === owner[1] && t.status !== "done").map((t) => t.title) };
  if (brandMatches.length > 1) return { type: "ambiguous", matches: brandMatches.slice(0, 15).map((b) => ({ brand_id: b.brand_id, brand_name: b.brand_name, industry: b.industry })), hint: "Ask the user which one, or call again with the exact name or ID." };
  return { type: "not_found", query, note: "No brand, opportunity, contact, campaign or team member matches. The data may not contain it." };
}

function brandDetail(d: Data, s: any, brandId: string, ok: (ts: number) => boolean) {
  const b = d.brandById.get(brandId);
  const quals = d.qual.filter((x) => x.brand_id === brandId && ok(x.effective_at)).sort((a, c) => a.effective_at - c.effective_at);
  const opps = s.opportunities.filter((o: any) => o.brand_id === brandId);
  return {
    brand: { brand_id: b.brand_id, name: b.brand_name, industry: b.industry, owner: d.team[b.owner_id] ?? b.owner_id, created_at: iso(b.created_at) },
    contacts: d.contacts.filter((c) => c.brand_id === brandId).map((c) => ({ contact_id: c.contact_id, name: c.contact_name, title: c.job_title })),
    current_qualification: quals.at(-1) ? { status: quals.at(-1).qualification_status, reason: quals.at(-1).reason, since: iso(quals.at(-1).effective_at), via: d.campaignById.get(quals.at(-1).sponsor_campaign_id)?.campaign_name } : null,
    qualification_history: quals.map((x) => ({ at: iso(x.effective_at), status: x.qualification_status, reason: x.reason })),
    opportunities: opps.map((o: any) => ({ ...slimOpp(o), stage_history: d.oppHist.filter((h) => h.opportunity_id === o.opportunity_id && ok(h.effective_at)).sort((a, c) => a.effective_at - c.effective_at).map((h) => ({ at: iso(h.effective_at), stage: h.stage, proposed_value_inr: h.proposed_value_inr, confirmed_value_inr: h.confirmed_value_inr, owner: d.team[h.owner_id] ?? h.owner_id, source: h.source, note: h.note })) })),
    interactions_total: d.interactions.filter((i) => i.brand_id === brandId && ok(i.occurred_at)).length,
    interactions_latest_15: d.interactions.filter((i) => i.brand_id === brandId && ok(i.occurred_at)).sort((a, c) => a.occurred_at - c.occurred_at).slice(-15).map(slimInt),
    payments: d.payments.filter((p) => opps.some((o: any) => o.opportunity_id === p.opportunity_id) && ok(p.received_at)).map((p) => ({ amount_inr: p.amount_inr, received_at: iso(p.received_at), method: p.method })),
    activations: d.activations.filter((a) => a.brand_id === brandId && ok(a.linked_at)).map((a) => ({ attendee_campaign: a.attendee_campaign_name, linked_at: iso(a.linked_at), note: a.activation_note })),
    tasks: d.tasks.filter((t) => t.brand_id === brandId || opps.some((o: any) => o.opportunity_id === t.opportunity_id)).map((t) => ({ task_id: t.task_id, title: t.title, status: t.status, due: t.due_date })),
  };
}

const slimInt = (i: any) => ({ at: iso(i.occurred_at), campaign: i.sponsor_campaign_id, event: i.event_type, outcome: i.outcome, contact: i.contact_id });

async function proposeAction(a: Json, ctx: ToolCtx) {
  const d = await loadData();
  const payload: Json = { action_type: a.action_type };
  if (a.action_type === "create_task") {
    if (!a.title) return { error: "create_task needs a title" };
    const c = a.campaign ? findCampaign(d, a.campaign) : null;
    if (a.campaign && !c) return { error: `Unknown campaign "${a.campaign}"` };
    if (a.opportunity_id && !d.oppById.has(a.opportunity_id)) return { error: `Unknown opportunity ${a.opportunity_id}` };
    Object.assign(payload, { title: a.title, description: a.description ?? null, owner_name: a.owner_name ?? null, due_date: a.due_date ?? null, priority: a.priority ?? "medium", sponsor_campaign_id: c?.sponsor_campaign_id ?? null, opportunity_id: a.opportunity_id ?? null });
  } else if (a.action_type === "update_task") {
    const t = d.tasks.find((x) => x.task_id === Number(a.task_id));
    if (!t) return { error: `Task ${a.task_id} not found` };
    Object.assign(payload, { task_id: t.task_id, title: t.title, changes: pick(a, ["status", "owner_name", "due_date", "priority"]) });
  } else if (a.action_type === "update_campaign") {
    const c = findCampaign(d, a.campaign);
    if (!c) return { error: `Unknown campaign "${a.campaign}"` };
    Object.assign(payload, { sponsor_campaign_id: c.sponsor_campaign_id, campaign_name: c.campaign_name, changes: pick(a, ["status", "budget_inr", "owner_name"]) });
  } else return { error: "Unsupported action_type" };
  const r = await q("INSERT INTO pending_actions (action_type, payload, rationale, evidence) VALUES ($1,$2,$3,$4) RETURNING action_id", [a.action_type, JSON.stringify(payload), a.rationale, a.evidence]);
  return { status: "PENDING_USER_CONFIRMATION", action_id: r[0].action_id, payload, instruction: "Tell the user a confirmation card is shown; do not say it is done." };
}

const pick = (o: Json, keys: string[]) => Object.fromEntries(keys.filter((k) => o[k] !== undefined && o[k] !== null && o[k] !== "").map((k) => [k, o[k]]));

/** Executes a pending action after the user confirmed it in the UI. */
export async function executeAction(actionId: number, decision: "confirm" | "reject") {
  const rows = await q("SELECT * FROM pending_actions WHERE action_id = $1", [actionId]);
  const act = rows[0];
  if (!act) throw new Error("Action not found");
  if (act.status !== "pending") return { status: act.status, result: act.result };
  if (decision === "reject") {
    await q("UPDATE pending_actions SET status='rejected', resolved_at=now() WHERE action_id=$1", [actionId]);
    return { status: "rejected" };
  }
  const p = typeof act.payload === "string" ? JSON.parse(act.payload) : act.payload;
  let result: Json = {};
  if (p.action_type === "create_task") {
    const r = await q(
      "INSERT INTO tasks (title, description, owner_name, due_date, priority, sponsor_campaign_id, opportunity_id, created_by, source_insight) VALUES ($1,$2,$3,$4,$5,$6,$7,'copilot',$8) RETURNING task_id",
      [p.title, p.description, p.owner_name, p.due_date, p.priority, p.sponsor_campaign_id, p.opportunity_id, act.evidence]);
    result = { task_id: r[0].task_id };
  } else if (p.action_type === "update_task") {
    const c = p.changes ?? {};
    await q("UPDATE tasks SET status=COALESCE($2,status), owner_name=COALESCE($3,owner_name), due_date=COALESCE($4,due_date), priority=COALESCE($5,priority), updated_at=now() WHERE task_id=$1",
      [p.task_id, c.status ?? null, c.owner_name ?? null, c.due_date ?? null, c.priority ?? null]);
    result = { task_id: p.task_id, updated: c };
  } else if (p.action_type === "update_campaign") {
    const c = p.changes ?? {};
    let ownerId: string | null = null;
    if (c.owner_name) ownerId = (await q("SELECT owner_id FROM team WHERE lower(owner_name)=lower($1)", [c.owner_name]))[0]?.owner_id ?? null;
    await q("UPDATE campaigns SET status=COALESCE($2,status), budget_inr=COALESCE($3,budget_inr), owner_id=COALESCE($4,owner_id), updated_at=now() WHERE sponsor_campaign_id=$1",
      [p.sponsor_campaign_id, c.status ?? null, c.budget_inr ?? null, ownerId]);
    result = { sponsor_campaign_id: p.sponsor_campaign_id, updated: c };
  }
  await q("UPDATE pending_actions SET status='confirmed', resolved_at=now(), result=$2 WHERE action_id=$1", [actionId, JSON.stringify(result)]);
  await logActivity("user (via copilot)", p.action_type, p.title ?? p.campaign_name ?? `task ${p.task_id}`, { ...p, result });
  return { status: "confirmed", result };
}

/** Tiny safe arithmetic evaluator (no eval). */
export function calc(expr: string): number {
  const src = expr.replace(/,/g, "").replace(/₹/g, "");
  let i = 0;
  const peek = () => src[i];
  const ws = () => { while (src[i] === " ") i++; };
  const numberTok = () => {
    ws();
    const m = /^\d+(\.\d+)?(e[+-]?\d+)?/i.exec(src.slice(i));
    if (!m) throw new Error(`Unexpected "${src.slice(i, i + 8)}" in expression`);
    i += m[0].length;
    return parseFloat(m[0]);
  };
  const factor = (): number => {
    ws();
    if (peek() === "-") { i++; return -factor(); }
    if (peek() === "+") { i++; return factor(); }
    if (peek() === "(") { i++; const v = expr0(); ws(); if (src[i] !== ")") throw new Error("Missing )"); i++; return v; }
    return numberTok();
  };
  const power = (): number => { const b = factor(); ws(); if (peek() === "^") { i++; return Math.pow(b, power()); } return b; };
  const term = (): number => {
    let v = power();
    for (;;) { ws(); const c = peek(); if (c === "*" || c === "/" || c === "%") { i++; const r = power(); v = c === "*" ? v * r : c === "/" ? v / r : v % r; } else return v; }
  };
  const expr0 = (): number => {
    let v = term();
    for (;;) { ws(); const c = peek(); if (c === "+" || c === "-") { i++; const r = term(); v = c === "+" ? v + r : v - r; } else return v; }
  };
  const v = expr0();
  ws();
  if (i < src.length) throw new Error(`Unexpected "${src.slice(i)}"`);
  if (!Number.isFinite(v)) throw new Error("Result is not finite (division by zero?)");
  return +v.toFixed(6);
}
