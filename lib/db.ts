import fs from "node:fs";
import path from "node:path";
import { seedDatabase } from "./seed";

export type Row = Record<string, any>;
export interface Db {
  query(sql: string, params?: unknown[]): Promise<{ rows: Row[] }>;
  exec(sql: string): Promise<void>;
}

let dbPromise: Promise<Db> | null = null;
let readyPromise: Promise<void> | null = null;

async function createDb(): Promise<Db> {
  // DATABASE_URL, or the names the Vercel <-> Supabase integration injects automatically
  const raw = process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.POSTGRES_PRISMA_URL;
  if (raw) {
    const { Pool, types } = await import("pg");
    // numeric/bigint come back as strings by default; our money columns are INTEGER so this is only a safety net
    types.setTypeParser(20, (v: string) => Number(v));
    const local = /@(localhost|127\.0\.0\.1)[:/]/.test(raw);
    // sslmode in the URL would override the ssl option below (pg treats "require" as verify-full,
    // which fails on Supabase's pooler certificate), so strip it and set TLS explicitly.
    let url = raw;
    try {
      const u = new URL(raw);
      for (const k of ["sslmode", "supa", "pgbouncer"]) u.searchParams.delete(k);
      url = u.toString();
    } catch { /* leave as is */ }
    const pool = new Pool({ connectionString: url, max: 3, ssl: local ? undefined : { rejectUnauthorized: false } });
    return {
      query: async (sql, params) => {
        const r = await pool.query(sql, params as any[]);
        return { rows: r.rows };
      },
      exec: async (sql) => {
        await pool.query(sql);
      },
    };
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = process.env.PGLITE_DIR || path.join(process.cwd(), ".pglite");
  const pg = dir === "memory" ? new PGlite() : new PGlite(dir);
  await pg.waitReady;
  return {
    query: async (sql, params) => {
      const r = await pg.query(sql, params as any[]);
      return { rows: r.rows as Row[] };
    },
    exec: async (sql) => {
      await pg.exec(sql);
    },
  };
}

export function getDb(): Promise<Db> {
  if (!dbPromise) dbPromise = createDb();
  return dbPromise;
}

export function schemaSql(): string {
  const p = path.join(process.cwd(), "db", "schema.sql");
  return fs.readFileSync(p, "utf8");
}

/** Creates tables and seeds the original dataset on first use. Idempotent and safe under concurrent cold starts. */
export async function ensureReady(): Promise<Db> {
  const db = await getDb();
  if (!readyPromise) {
    readyPromise = (async () => {
      await db.exec(schemaSql());
      const r = await db.query("SELECT value FROM meta WHERE key = 'seeded'");
      if (!r.rows.length) await seedDatabase(db);
    })().catch((e) => {
      readyPromise = null;
      throw e;
    });
  }
  await readyPromise;
  return db;
}

export async function q(sql: string, params?: unknown[]): Promise<Row[]> {
  const db = await ensureReady();
  return (await db.query(sql, params)).rows;
}

export async function logActivity(actor: string, action: string, entity: string, detail: unknown) {
  await q("INSERT INTO activity_log (actor, action, entity, detail) VALUES ($1,$2,$3,$4)", [
    actor,
    action,
    entity,
    JSON.stringify(detail ?? {}),
  ]);
}

/** Forces the next ensureReady() to re-create and re-seed (used by the reset endpoint). */
export function resetReady() {
  readyPromise = null;
}
