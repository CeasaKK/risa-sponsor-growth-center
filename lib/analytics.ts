/**
 * Single source of truth for every number in the product. The dashboard, the decision rules and the AI copilot
 * all call these pure functions, so a figure shown on screen and a figure quoted by the copilot cannot disagree.
 *
 * Rules taken from the dataset's Read me:
 *  - a selected date means the END of that day in Asia/Kolkata
 *  - histories are full-state versions: use the latest version <= cutoff per entity, never sum versions
 *  - duplicates with the same stable ID are import retries (removed at seed time)
 *  - outreach attempts, contacts, responding brands, qualified brands and confirmed partnerships are different populations
 *  - a positive reply is not qualification; confirmed value is not cash received
 */
import { q } from "./db";

export const STAGES = ["prospecting", "contacted", "proposal_sent", "negotiating", "partner_confirmed", "lost", "withdrawn"] as const;
export const OPEN_STAGES = ["prospecting", "contacted", "proposal_sent", "negotiating"];
export const CLOSED_STAGES = ["partner_confirmed", "lost", "withdrawn"];
const PROGRESSION = ["prospecting", "contacted", "proposal_sent", "negotiating", "partner_confirmed"];
export const ROOT_EVENTS = ["outreach_sent", "introduction_received", "web_inbound"];
export const STALE_DAYS = 14;

export interface Data {
  event: { event_name: string; history_start: string; history_end: string; event_starts_at: number; event_ends_at: number; currency: string };
  targets: any[]; team: Record<string, string>; brands: any[]; contacts: any[]; campaigns: any[]; interactions: any[];
  qual: any[]; opps: any[]; oppHist: any[]; activations: any[]; payments: any[]; tasks: any[]; importLog: any[];
  brandById: Map<string, any>; campaignById: Map<string, any>; oppById: Map<string, any>; contactById: Map<string, any>;
}

const t = (v: any): number => (v == null ? NaN : v instanceof Date ? v.getTime() : new Date(v).getTime());

export async function loadData(): Promise<Data> {
  const [event, targets, team, brands, contacts, campaigns, interactions, qual, opps, oppHist, activations, payments, tasks, importLog] =
    await Promise.all([
      q("SELECT * FROM event LIMIT 1"),
      q("SELECT * FROM targets ORDER BY effective_at"),
      q("SELECT * FROM team"),
      q("SELECT * FROM brands"),
      q("SELECT * FROM contacts"),
      q("SELECT * FROM campaigns ORDER BY (source = 'plan'), sponsor_campaign_id"),
      q("SELECT * FROM interactions"),
      q("SELECT * FROM qualification_history"),
      q("SELECT * FROM opportunities"),
      q("SELECT * FROM opportunity_history"),
      q("SELECT * FROM activations"),
      q("SELECT * FROM payments"),
      q("SELECT * FROM tasks ORDER BY task_id"),
      q("SELECT * FROM import_log ORDER BY table_name"),
    ]);
  const ts = (rows: any[], ...cols: string[]) => rows.map((r) => { const o = { ...r }; for (const c of cols) o[c] = t(r[c]); return o; });
  const d: Data = {
    event: { ...(event[0] as any), event_starts_at: t(event[0].event_starts_at), event_ends_at: t(event[0].event_ends_at) },
    targets: ts(targets, "effective_at"),
    team: Object.fromEntries(team.map((r) => [r.owner_id, r.owner_name])),
    brands: ts(brands, "created_at"),
    contacts: ts(contacts, "created_at"),
    campaigns: ts(campaigns, "planned_start_at", "planned_end_at", "created_at"),
    interactions: ts(interactions, "occurred_at"),
    qual: ts(qual, "effective_at"),
    opps: ts(opps, "created_at"),
    oppHist: ts(oppHist, "effective_at").map((h) => ({ ...h, proposed_value_inr: num(h.proposed_value_inr), confirmed_value_inr: num(h.confirmed_value_inr) })),
    activations: ts(activations, "linked_at"),
    payments: ts(payments, "received_at").map((p) => ({ ...p, amount_inr: num(p.amount_inr) })),
    tasks,
    importLog,
    brandById: new Map(), campaignById: new Map(), oppById: new Map(), contactById: new Map(),
  };
  d.brands.forEach((b) => d.brandById.set(b.brand_id, b));
  d.campaigns.forEach((c) => d.campaignById.set(c.sponsor_campaign_id, c));
  d.opps.forEach((o) => d.oppById.set(o.opportunity_id, o));
  d.contacts.forEach((c) => d.contactById.set(c.contact_id, c));
  return d;
}

function num(v: any) { return v == null ? null : Number(v); }

/** "2025-03-31" -> end of that day in IST. null/"latest" -> no cutoff. */
export function cutoffFor(asOf?: string | null): number | null {
  if (!asOf || asOf === "latest") return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(asOf.trim());
  if (!m) throw new Error(`as_of must be YYYY-MM-DD or "latest", got "${asOf}"`);
  return Date.parse(`${m[1]}-${m[2]}-${m[3]}T23:59:59.999+05:30`);
}

const within = (ts: number, cutoff: number | null) => cutoff == null || ts <= cutoff;

function latestBy<T extends Record<string, any>>(rows: T[], key: string, cutoff: number | null, tsField = "effective_at"): Map<string, T> {
  const best = new Map<string, T>();
  for (const r of rows) {
    if (!within(r[tsField], cutoff)) continue;
    const cur = best.get(r[key]);
    // tie-break on history_id so the result is deterministic
    if (!cur || r[tsField] > cur[tsField] || (r[tsField] === cur[tsField] && String(r.history_id) > String(cur.history_id))) best.set(r[key], r);
  }
  return best;
}

/** Reference "now" for ages: the cutoff, or (live) the end of the data window, or a newer app edit. */
export function referenceTime(d: Data, cutoff: number | null): number {
  if (cutoff != null) return cutoff;
  return Date.parse(`${d.event.history_end}T23:59:59.999+05:30`);
}

export interface CampaignMetrics {
  sponsor_campaign_id: string; campaign_name: string; channel: string; owner: string; status: string; source: string;
  budget_inr: number | null; spent_inr: number | null;
  attempts: number; outreach_sent: number; delivered: number; replies: number; positive_replies: number; neutral_replies: number;
  not_interested: number; wrong_contact: number; opt_outs: number; inbound_forms: number; introductions: number;
  meetings_booked: number; meetings_held: number;
  brands_touched: number; brands_responded: number; brands_positive: number; brands_met: number;
  qualified_brands: number; opportunities: number; proposals_reached: number; confirmed: number; confirmed_value_inr: number;
  lost: number; withdrawn: number; open_opportunities: number; open_pipeline_inr: number; stale_open_deals: number;
  response_rate: number | null; meeting_rate: number | null; qualification_rate: number | null; touch_to_confirm_rate: number | null;
  win_rate_closed: number | null; avg_confirmed_deal_inr: number | null; cost_per_confirmed_inr: number | null;
  decision: Decision;
}
export interface Decision { verdict: "SCALE" | "CHANGE" | "STOP" | "HOLD" | "TOO EARLY" | "NOT STARTED"; reason: string; rule: string }

const rate = (a: number, b: number) => (b > 0 ? a / b : null);

/** Thresholds used for scale / change / stop. Mirrors Slide 3. */
export const RULES = {
  minEvidenceBrands: 15,
  minEvidenceConfirmed: 5,
  stopIfTouchedAtLeast: 30,
  stopIfMeetingRateBelow: 0.15,
  scaleIfTouchToConfirmAtLeast: 0.25,
  scaleIfWinRateAtLeast: 0.6,
  changeIfStaleOpenDealsAtLeast: 3,
};

export function decide(m: Omit<CampaignMetrics, "decision">): Decision {
  if (m.status === "planned" && m.brands_touched === 0)
    return { verdict: "NOT STARTED", reason: "Planned campaign with no recorded activity yet.", rule: "no activity" };
  const enough = m.brands_touched >= RULES.minEvidenceBrands || m.confirmed >= RULES.minEvidenceConfirmed;
  if (!enough)
    return { verdict: "TOO EARLY", reason: `Only ${m.brands_touched} brands touched and ${m.confirmed} confirmed; need >=${RULES.minEvidenceBrands} brands or >=${RULES.minEvidenceConfirmed} confirmations before judging.`, rule: "minimum evidence" };
  const t2c = m.touch_to_confirm_rate ?? 0;
  if (t2c >= RULES.scaleIfTouchToConfirmAtLeast || (m.confirmed >= 3 && (m.win_rate_closed ?? 0) >= RULES.scaleIfWinRateAtLeast))
    return { verdict: "SCALE", reason: `${pct(t2c)} of touched brands became confirmed partners (${m.confirmed} of ${m.brands_touched}); closed-deal win rate ${pct(m.win_rate_closed)}.`, rule: `touch-to-confirm >= ${pct(RULES.scaleIfTouchToConfirmAtLeast)} or win rate >= ${pct(RULES.scaleIfWinRateAtLeast)} with >=3 wins` };
  if (m.confirmed === 0 && m.brands_touched >= RULES.stopIfTouchedAtLeast && (m.meeting_rate ?? 0) < RULES.stopIfMeetingRateBelow)
    return { verdict: "STOP", reason: `${m.brands_touched} brands touched, meeting rate ${pct(m.meeting_rate)} and zero confirmed partners.`, rule: `>=${RULES.stopIfTouchedAtLeast} brands, meeting rate < ${pct(RULES.stopIfMeetingRateBelow)}, 0 confirmed` };
  if (m.confirmed === 0 || m.stale_open_deals >= RULES.changeIfStaleOpenDealsAtLeast)
    return { verdict: "CHANGE", reason: `Brands do take meetings (${pct(m.meeting_rate)}) but deals do not close: ${m.confirmed} confirmed, ${m.stale_open_deals} open deals with no stage change for ${STALE_DAYS}+ days.`, rule: `0 confirmed or >=${RULES.changeIfStaleOpenDealsAtLeast} stale open deals` };
  return { verdict: "HOLD", reason: `Converting, but below scale thresholds (touch-to-confirm ${pct(t2c)}).`, rule: "between thresholds" };
}

export const pct = (v: number | null | undefined) => (v == null ? "n/a" : `${(v * 100).toFixed(1)}%`);
export const inr = (v: number | null | undefined) => (v == null ? "n/a" : `₹${Math.round(v).toLocaleString("en-IN")}`);

export function snapshot(d: Data, asOf?: string | null) {
  const cutoff = cutoffFor(asOf);
  const ref = referenceTime(d, cutoff);
  const ints = d.interactions.filter((i) => within(i.occurred_at, cutoff));
  const opps = d.opps.filter((o) => within(o.created_at, cutoff));
  const hist = d.oppHist.filter((h) => within(h.effective_at, cutoff));
  const latestOpp = latestBy(hist, "opportunity_id", cutoff);
  const latestQual = latestBy(d.qual, "brand_id", cutoff);
  const payments = d.payments.filter((p) => within(p.received_at, cutoff));
  const brands = d.brands.filter((b) => within(b.created_at, cutoff));

  const reached = new Map<string, Set<string>>();
  for (const h of hist) {
    if (!reached.has(h.opportunity_id)) reached.set(h.opportunity_id, new Set());
    reached.get(h.opportunity_id)!.add(h.stage);
  }
  const reachedProposal = (oid: string) => {
    const s = reached.get(oid);
    return !!s && ["proposal_sent", "negotiating", "partner_confirmed"].some((x) => s.has(x));
  };

  const brandSets = (list: any[]) => {
    const touched = new Set<string>(), responded = new Set<string>(), positive = new Set<string>(), met = new Set<string>();
    for (const i of list) {
      if (ROOT_EVENTS.includes(i.event_type)) touched.add(i.brand_id);
      if (["replied", "web_inbound", "introduction_received"].includes(i.event_type)) responded.add(i.brand_id);
      if (i.outcome === "positive" || i.event_type === "web_inbound" || i.event_type === "introduction_received") positive.add(i.brand_id);
      if (i.event_type === "meeting_held") met.add(i.brand_id);
    }
    return { touched, responded, positive, met };
  };
  const all = brandSets(ints);

  const oppRows = opps.map((o) => {
    const l = latestOpp.get(o.opportunity_id);
    const brand = d.brandById.get(o.brand_id);
    const camp = d.campaignById.get(o.sponsor_campaign_id);
    const stage = l?.stage ?? "prospecting";
    const paid = payments.filter((p) => p.opportunity_id === o.opportunity_id).reduce((s, p) => s + p.amount_inr, 0);
    const lastChange = l?.effective_at ?? o.created_at;
    return {
      opportunity_id: o.opportunity_id, opportunity_name: o.opportunity_name, brand_id: o.brand_id, brand_name: brand?.brand_name,
      industry: brand?.industry, sponsor_campaign_id: o.sponsor_campaign_id, campaign_name: camp?.campaign_name, channel: camp?.channel,
      support_type: o.support_type, stage, owner: d.team[l?.owner_id] ?? l?.owner_id ?? null, owner_id: l?.owner_id ?? null,
      proposed_value_inr: l?.proposed_value_inr ?? null, confirmed_value_inr: stage === "partner_confirmed" ? l?.confirmed_value_inr ?? 0 : 0,
      cash_received_inr: paid, created_at: iso(o.created_at), last_stage_change: iso(lastChange),
      days_since_change: Math.max(0, Math.floor((ref - lastChange) / 86400000)),
      reached_proposal: reachedProposal(o.opportunity_id), source: o.source,
    };
  });
  for (const r of oppRows) (r as any).stale = OPEN_STAGES.includes(r.stage) && r.days_since_change >= STALE_DAYS;

  // empirical stage -> win probability, from opps closed as of the cutoff
  const stageProb: Record<string, { p: number | null; n: number }> = {};
  for (const s of OPEN_STAGES) {
    const closedReached = oppRows.filter((r) => CLOSED_STAGES.includes(r.stage) && reached.get(r.opportunity_id)?.has(s));
    const won = closedReached.filter((r) => r.stage === "partner_confirmed").length;
    stageProb[s] = { p: closedReached.length ? won / closedReached.length : null, n: closedReached.length };
  }

  // Win probability for an open deal: same campaign's closed-deal win rate when it has >=3 closed deals
  // (cold channels and warm channels behave very differently), else the pooled stage rate. Stale deals and any
  // deal still open once the event has started get 0, because they cannot close before the festival.
  const eventStarted = ref >= d.event.event_starts_at;
  const winProb = (r: any): { p: number; basis: string } => {
    if (eventStarted) return { p: 0, basis: "event already started" };
    if (r.stale) return { p: 0, basis: `stale ${STALE_DAYS}+ days` };
    const closedSame = oppRows.filter((x) => x.sponsor_campaign_id === r.sponsor_campaign_id && CLOSED_STAGES.includes(x.stage));
    if (closedSame.length >= 3) {
      const w = closedSame.filter((x) => x.stage === "partner_confirmed").length / closedSame.length;
      return { p: w, basis: `campaign closed-deal win rate (${closedSame.length} closed)` };
    }
    const sp = stageProb[r.stage];
    return { p: sp?.p ?? 0, basis: sp?.p == null ? "no closed deals yet" : `pooled ${r.stage} win rate (${sp.n} closed)` };
  };
  for (const r of oppRows as any[]) if (OPEN_STAGES.includes(r.stage)) { const w = winProb(r); r.win_probability = +w.p.toFixed(3); r.win_probability_basis = w.basis; }

  const confirmed = oppRows.filter((r) => r.stage === "partner_confirmed");
  const open = oppRows.filter((r) => OPEN_STAGES.includes(r.stage));
  const confirmedValue = sum(confirmed.map((r) => r.confirmed_value_inr));
  const confirmedCash = sum(confirmed.filter((r) => r.support_type === "cash").map((r) => r.confirmed_value_inr));
  const weighted = sum(open.map((r: any) => (r.proposed_value_inr ?? 0) * r.win_probability));
  const expectedWins = sum(open.map((r: any) => r.win_probability));
  const qualCounts = countBy([...latestQual.values()], "qualification_status");
  const qualifiedBrands = [...latestQual.values()].filter((v) => v.qualification_status === "qualified");

  const target = [...d.targets].filter((x) => within(x.effective_at, cutoff)).sort((a, b) => a.effective_at - b.effective_at).pop() ?? null;
  const cash = sum(payments.map((p) => p.amount_inr));

  const kpis = {
    target_brands: brands.length,
    brands_touched: all.touched.size,
    brands_responded: all.responded.size,
    brands_positive: all.positive.size,
    brands_met: all.met.size,
    qualified_brands: qualifiedBrands.length,
    brands_with_opportunity: new Set(opps.map((o) => o.brand_id)).size,
    opportunities: opps.length,
    proposals_reached: oppRows.filter((r) => r.reached_proposal).length,
    confirmed_partnerships: confirmed.length,
    confirmed_value_inr: confirmedValue,
    confirmed_cash_value_inr: confirmedCash,
    confirmed_in_kind_value_inr: confirmedValue - confirmedCash,
    cash_collected_inr: cash,
    open_opportunities: open.length,
    open_pipeline_inr: sum(open.map((r) => r.proposed_value_inr ?? 0)),
    weighted_pipeline_inr: Math.round(weighted),
    projected_confirmed_count: +(confirmed.length + expectedWins).toFixed(1),
    projected_confirmed_value_inr: Math.round(confirmedValue + weighted),
    lost: oppRows.filter((r) => r.stage === "lost").length,
    withdrawn: oppRows.filter((r) => r.stage === "withdrawn").length,
    stale_open_deals: open.filter((r: any) => r.stale).length,
    outreach_attempts: new Set(ints.map((i) => i.attempt_id)).size,
    messages_sent: ints.filter((i) => i.event_type === "outreach_sent").length,
    meetings_held: ints.filter((i) => i.event_type === "meeting_held").length,
    opt_outs: ints.filter((i) => i.event_type === "opt_out").length,
  };

  const targets = target && {
    version: target.target_version, effective_at: iso(target.effective_at), source: target.source,
    qualified_brands_goal: target.qualified_brands_goal, confirmed_partnerships_goal: target.confirmed_partnerships_goal,
    confirmed_value_goal_inr: target.confirmed_value_goal_inr ?? null, cash_collected_goal_inr: target.cash_collected_goal_inr ?? null,
    qualified_attainment: rate(kpis.qualified_brands, target.qualified_brands_goal),
    confirmed_attainment: rate(kpis.confirmed_partnerships, target.confirmed_partnerships_goal),
    confirmed_gap: Math.max(0, (target.confirmed_partnerships_goal ?? 0) - kpis.confirmed_partnerships),
    qualified_gap: Math.max(0, (target.qualified_brands_goal ?? 0) - kpis.qualified_brands),
  };

  const campaigns: CampaignMetrics[] = d.campaigns.map((c) => {
    const cid = c.sponsor_campaign_id;
    const ci = ints.filter((i) => i.sponsor_campaign_id === cid);
    const bs = brandSets(ci);
    const co = oppRows.filter((r) => r.sponsor_campaign_id === cid);
    const conf = co.filter((r) => r.stage === "partner_confirmed");
    const closed = co.filter((r) => CLOSED_STAGES.includes(r.stage));
    const cnt = (et: string, oc?: string) => ci.filter((i) => i.event_type === et && (!oc || i.outcome === oc)).length;
    const m = {
      sponsor_campaign_id: cid, campaign_name: c.campaign_name, channel: c.channel, owner: d.team[c.owner_id] ?? c.owner_id,
      status: c.status, source: c.source, budget_inr: c.budget_inr == null ? null : Number(c.budget_inr), spent_inr: c.spent_inr == null ? null : Number(c.spent_inr),
      attempts: new Set(ci.map((i) => i.attempt_id)).size,
      outreach_sent: cnt("outreach_sent"), delivered: cnt("delivered"), replies: cnt("replied"),
      positive_replies: cnt("replied", "positive"), neutral_replies: cnt("replied", "neutral"), not_interested: cnt("replied", "not_interested"),
      wrong_contact: cnt("replied", "wrong_contact"), opt_outs: cnt("opt_out"), inbound_forms: cnt("web_inbound"), introductions: cnt("introduction_received"),
      meetings_booked: cnt("meeting_booked"), meetings_held: cnt("meeting_held"),
      brands_touched: bs.touched.size, brands_responded: bs.responded.size, brands_positive: bs.positive.size, brands_met: bs.met.size,
      qualified_brands: qualifiedBrands.filter((v) => v.sponsor_campaign_id === cid).length,
      opportunities: co.length, proposals_reached: co.filter((r) => r.reached_proposal).length,
      confirmed: conf.length, confirmed_value_inr: sum(conf.map((r) => r.confirmed_value_inr)),
      lost: co.filter((r) => r.stage === "lost").length, withdrawn: co.filter((r) => r.stage === "withdrawn").length,
      open_opportunities: co.filter((r) => OPEN_STAGES.includes(r.stage)).length,
      open_pipeline_inr: sum(co.filter((r) => OPEN_STAGES.includes(r.stage)).map((r) => r.proposed_value_inr ?? 0)),
      stale_open_deals: co.filter((r: any) => r.stale).length,
      response_rate: rate(bs.responded.size, bs.touched.size), meeting_rate: rate(bs.met.size, bs.touched.size),
      qualification_rate: rate(qualifiedBrands.filter((v) => v.sponsor_campaign_id === cid).length, bs.touched.size),
      touch_to_confirm_rate: rate(conf.length, bs.touched.size),
      win_rate_closed: rate(conf.length, closed.length),
      avg_confirmed_deal_inr: conf.length ? sum(conf.map((r) => r.confirmed_value_inr)) / conf.length : null,
      cost_per_confirmed_inr: c.spent_inr && conf.length ? Number(c.spent_inr) / conf.length : null,
    };
    return { ...m, decision: decide(m) };
  });

  const group = (key: "owner" | "industry" | "channel") => {
    const keys = new Set<string>(oppRows.map((r: any) => r[key] ?? "unknown"));
    if (key === "industry") brands.forEach((b) => keys.add(b.industry));
    return [...keys].map((k) => {
      const rows = oppRows.filter((r: any) => (r[key] ?? "unknown") === k);
      const c = rows.filter((r) => r.stage === "partner_confirmed");
      const extra: any = {};
      if (key === "industry") {
        const bids = new Set(brands.filter((b) => b.industry === k).map((b) => b.brand_id));
        extra.target_brands = bids.size;
        extra.brands_touched = [...all.touched].filter((b) => bids.has(b)).length;
        extra.qualified_brands = qualifiedBrands.filter((v) => bids.has(v.brand_id)).length;
      }
      if (key === "channel") {
        const cids = new Set(d.campaigns.filter((x) => x.channel === k).map((x) => x.sponsor_campaign_id));
        const bs = brandSets(ints.filter((i) => cids.has(i.sponsor_campaign_id)));
        extra.brands_touched = bs.touched.size; extra.brands_met = bs.met.size;
      }
      return {
        [key]: k, ...extra, opportunities: rows.length, open: rows.filter((r) => OPEN_STAGES.includes(r.stage)).length,
        confirmed: c.length, confirmed_value_inr: sum(c.map((r) => r.confirmed_value_inr)),
        lost: rows.filter((r) => r.stage === "lost" || r.stage === "withdrawn").length,
        open_pipeline_inr: sum(rows.filter((r) => OPEN_STAGES.includes(r.stage)).map((r) => r.proposed_value_inr ?? 0)),
        stale_open_deals: rows.filter((r: any) => r.stale).length,
      };
    }).sort((a, b) => b.confirmed_value_inr - a.confirmed_value_inr);
  };

  const funnel = [
    { step: "Target brands", count: kpis.target_brands, unit: "brands" },
    { step: "Brands touched", count: kpis.brands_touched, unit: "brands" },
    { step: "Brands responded", count: kpis.brands_responded, unit: "brands" },
    { step: "Brands met (meeting held)", count: kpis.brands_met, unit: "brands" },
    { step: "Qualified brands", count: kpis.qualified_brands, unit: "brands" },
    { step: "Opportunities created", count: kpis.opportunities, unit: "opportunities" },
    { step: "Reached proposal", count: kpis.proposals_reached, unit: "opportunities" },
    { step: "Confirmed partnerships", count: kpis.confirmed_partnerships, unit: "opportunities" },
  ];

  return {
    as_of: cutoff == null ? "latest" : asOf!, cutoff_iso: cutoff == null ? null : new Date(cutoff).toISOString(),
    reference_time: new Date(ref).toISOString(), event_started_by_reference: eventStarted,
    event: d.event, targets, kpis, funnel,
    qualification_mix: qualCounts, stage_mix: countBy(oppRows, "stage"),
    stage_win_probability: stageProb,
    campaigns, by_owner: group("owner"), by_industry: group("industry"), by_channel: group("channel"),
    opportunities: oppRows,
    stale_deals: open.filter((r: any) => r.stale).sort((a, b) => (b.proposed_value_inr ?? 0) - (a.proposed_value_inr ?? 0)),
    data_notes: dataNotes(d),
  };
}

export type Snapshot = ReturnType<typeof snapshot>;

/** Weekly series (week ending Sunday, IST). Each point is a point-in-time snapshot, so nothing leaks backwards. */
export function trend(d: Data, asOf?: string | null) {
  const cutoff = cutoffFor(asOf);
  const start = Date.parse(`${d.event.history_start}T00:00:00+05:30`);
  const endLimit = cutoff ?? Date.parse(`${d.event.history_end}T23:59:59.999+05:30`);
  const pts: any[] = [];
  // first Sunday on/after start
  let wk = start;
  while (new Date(wk + 5.5 * 3600000).getUTCDay() !== 0) wk += 86400000;
  for (let end = wk; ; end += 7 * 86400000) {
    const e = Math.min(end + 86400000 - 1, endLimit);
    const day = new Date(e + 5.5 * 3600000).toISOString().slice(0, 10);
    const s = snapshot(d, day);
    const weekStart = e - 7 * 86400000;
    const wInts = d.interactions.filter((i) => i.occurred_at > weekStart && i.occurred_at <= e);
    pts.push({
      week_ending: day,
      messages_sent: wInts.filter((i) => i.event_type === "outreach_sent").length,
      replies: wInts.filter((i) => i.event_type === "replied").length,
      meetings_held: wInts.filter((i) => i.event_type === "meeting_held").length,
      cum_brands_touched: s.kpis.brands_touched,
      cum_qualified_brands: s.kpis.qualified_brands,
      cum_confirmed: s.kpis.confirmed_partnerships,
      cum_confirmed_value_inr: s.kpis.confirmed_value_inr,
      open_pipeline_inr: s.kpis.open_pipeline_inr,
      confirmed_goal: s.targets?.confirmed_partnerships_goal ?? null,
      qualified_goal: s.targets?.qualified_brands_goal ?? null,
    });
    if (e >= endLimit) break;
  }
  return pts;
}

export function dataNotes(d: Data) {
  return {
    duplicates_removed_at_import: d.importLog.filter((r) => r.duplicates_removed > 0).map((r) => `${r.table_name}: ${r.duplicates_removed}`),
    not_in_source_data: [
      "Marketing / acquisition spend for sponsor campaigns (budget and spend fields are app-entered; empty unless someone fills them)",
      "Cash actually received (payments are app-entered; confirmed value is a reported deal value, not bank receipt)",
      "Reasons for lost / withdrawn deals",
      "Sponsor deliverable cost, tax, or invoice terms",
      "Causal uplift of sponsor activations on attendance (activations are associations only)",
      "Any data for the next edition: plan campaigns (source='plan') are assumptions",
    ],
    definitions: {
      brands_touched: "Distinct brands with outreach_sent, introduction_received or web_inbound on or before the cutoff",
      brands_responded: "Distinct brands with a reply (any classification), an inbound form, or an introduction",
      qualified_brands: "Brands whose latest qualification version on or before the cutoff is 'qualified'",
      proposals_reached: "Opportunities whose history reached proposal_sent, negotiating or partner_confirmed by the cutoff",
      confirmed: "Opportunities whose latest stage on or before the cutoff is partner_confirmed",
      stale: `Open opportunity with no stage version for ${STALE_DAYS}+ days before the reference time`,
      weighted_pipeline: "Open proposed value x empirical win probability of its current stage (from deals already closed by the cutoff). Estimate, not data.",
    },
  };
}

export function sum(a: number[]) { return a.reduce((s, x) => s + (Number.isFinite(x) ? x : 0), 0); }
export function countBy(rows: any[], key: string) {
  const o: Record<string, number> = {};
  for (const r of rows) o[r[key]] = (o[r[key]] ?? 0) + 1;
  return o;
}
/** IST timestamp text, e.g. 2025-03-31T12:00+05:30 */
export function iso(ms: number) { return Number.isFinite(ms) ? new Date(ms + 5.5 * 3600000).toISOString().slice(0, 16) + "+05:30" : null; }
