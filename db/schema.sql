-- Sponsor Growth Center schema. Source tables mirror the RISA sponsor dataset (deduplicated on stable IDs);
-- columns marked APP are added by this product and never come from the source pack.
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);

CREATE TABLE IF NOT EXISTS event (
  event_name TEXT PRIMARY KEY, history_start TEXT, history_end TEXT,
  event_starts_at TIMESTAMPTZ, event_ends_at TIMESTAMPTZ, timezone TEXT, currency TEXT
);

CREATE TABLE IF NOT EXISTS targets (
  target_id TEXT PRIMARY KEY, effective_at TIMESTAMPTZ NOT NULL,
  qualified_brands_goal INTEGER, confirmed_partnerships_goal INTEGER,
  confirmed_value_goal_inr INTEGER, -- APP (optional)
  cash_collected_goal_inr INTEGER,  -- APP (optional)
  target_version TEXT, source TEXT NOT NULL DEFAULT 'source'
);

CREATE TABLE IF NOT EXISTS team (owner_id TEXT PRIMARY KEY, owner_name TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS brands (
  brand_id TEXT PRIMARY KEY, brand_name TEXT NOT NULL, industry TEXT, owner_id TEXT,
  created_at TIMESTAMPTZ, source TEXT NOT NULL DEFAULT 'source'
);

CREATE TABLE IF NOT EXISTS contacts (
  contact_id TEXT PRIMARY KEY, contact_name TEXT, job_title TEXT, brand_id TEXT, created_at TIMESTAMPTZ,
  source TEXT NOT NULL DEFAULT 'source'
);

CREATE TABLE IF NOT EXISTS campaigns (
  sponsor_campaign_id TEXT PRIMARY KEY, campaign_name TEXT NOT NULL, channel TEXT, objective TEXT, audience TEXT,
  owner_id TEXT, planned_start_at TIMESTAMPTZ, planned_end_at TIMESTAMPTZ, created_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'active',   -- APP: planned | active | paused | stopped | completed
  budget_inr INTEGER,                      -- APP: not in source data
  spent_inr INTEGER,                       -- APP: not in source data
  notes TEXT,                              -- APP
  source TEXT NOT NULL DEFAULT 'source',
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS interactions (
  interaction_id TEXT PRIMARY KEY, attempt_id TEXT, origin_interaction_id TEXT, brand_id TEXT, contact_id TEXT,
  sponsor_campaign_id TEXT, owner_id TEXT, channel TEXT, event_type TEXT, outcome TEXT, summary TEXT,
  occurred_at TIMESTAMPTZ NOT NULL, source TEXT NOT NULL DEFAULT 'source'
);

CREATE TABLE IF NOT EXISTS qualification_history (
  history_id TEXT PRIMARY KEY, brand_id TEXT NOT NULL, qualification_status TEXT NOT NULL, reason TEXT,
  sponsor_campaign_id TEXT, effective_at TIMESTAMPTZ NOT NULL, source TEXT NOT NULL DEFAULT 'source'
);

CREATE TABLE IF NOT EXISTS opportunities (
  opportunity_id TEXT PRIMARY KEY, opportunity_name TEXT NOT NULL, brand_id TEXT NOT NULL, primary_contact_id TEXT,
  sponsor_campaign_id TEXT, support_type TEXT, created_at TIMESTAMPTZ NOT NULL, source TEXT NOT NULL DEFAULT 'source'
);

CREATE TABLE IF NOT EXISTS opportunity_history (
  history_id TEXT PRIMARY KEY, opportunity_id TEXT NOT NULL, stage TEXT NOT NULL,
  proposed_value_inr INTEGER, confirmed_value_inr INTEGER, owner_id TEXT,
  effective_at TIMESTAMPTZ NOT NULL, note TEXT, source TEXT NOT NULL DEFAULT 'source'
);

CREATE TABLE IF NOT EXISTS activations (
  activation_id TEXT PRIMARY KEY, brand_id TEXT, opportunity_id TEXT, attendee_campaign_id TEXT,
  attendee_campaign_name TEXT, activation_note TEXT, linked_at TIMESTAMPTZ
);

-- APP tables
CREATE TABLE IF NOT EXISTS payments (
  payment_id TEXT PRIMARY KEY, opportunity_id TEXT NOT NULL, amount_inr INTEGER NOT NULL,
  received_at TIMESTAMPTZ NOT NULL, method TEXT, note TEXT, created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tasks (
  task_id SERIAL PRIMARY KEY, title TEXT NOT NULL, description TEXT, owner_name TEXT, due_date TEXT,
  status TEXT NOT NULL DEFAULT 'todo', priority TEXT NOT NULL DEFAULT 'medium',
  sponsor_campaign_id TEXT, opportunity_id TEXT, brand_id TEXT,
  created_by TEXT NOT NULL DEFAULT 'user', source_insight TEXT,
  created_at TIMESTAMPTZ DEFAULT now(), updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pending_actions (
  action_id SERIAL PRIMARY KEY, action_type TEXT NOT NULL, payload JSONB NOT NULL, rationale TEXT, evidence TEXT,
  status TEXT NOT NULL DEFAULT 'pending', result JSONB, created_at TIMESTAMPTZ DEFAULT now(), resolved_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id SERIAL PRIMARY KEY, session_id TEXT NOT NULL, role TEXT NOT NULL, content TEXT NOT NULL,
  meta JSONB, created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS import_log (
  table_name TEXT PRIMARY KEY, raw_rows INTEGER, unique_rows INTEGER, duplicates_removed INTEGER, imported_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS activity_log (
  id SERIAL PRIMARY KEY, at TIMESTAMPTZ DEFAULT now(), actor TEXT, action TEXT, entity TEXT, detail JSONB
);

CREATE INDEX IF NOT EXISTS ix_int_brand ON interactions(brand_id);
CREATE INDEX IF NOT EXISTS ix_oh_opp ON opportunity_history(opportunity_id);
CREATE INDEX IF NOT EXISTS ix_qh_brand ON qualification_history(brand_id);
