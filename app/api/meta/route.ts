import { handle, json } from "@/lib/api";
import { q } from "@/lib/db";
export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  const [team, brands, contacts, campaigns, importLog, activity, event, targets] = await Promise.all([
    q("SELECT owner_id, owner_name FROM team ORDER BY owner_name"),
    q("SELECT brand_id, brand_name, industry FROM brands ORDER BY brand_name"),
    q("SELECT contact_id, contact_name, brand_id, job_title FROM contacts ORDER BY contact_name"),
    q("SELECT sponsor_campaign_id, campaign_name, channel, status, source FROM campaigns ORDER BY (source='plan'), sponsor_campaign_id"),
    q("SELECT * FROM import_log ORDER BY table_name"),
    q("SELECT id, at, actor, action, entity, detail FROM activity_log ORDER BY id DESC LIMIT 100"),
    q("SELECT * FROM event LIMIT 1"),
    q("SELECT * FROM targets ORDER BY effective_at"),
  ]);
  return json({ team, brands, contacts, campaigns, importLog, activity, event: event[0], targets });
});
