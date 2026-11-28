import { NextResponse } from "next/server";

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status });
export const fail = (message: string, status = 400) => NextResponse.json({ error: message }, { status });
export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 5).toUpperCase()}`;

export async function body(req: Request): Promise<Record<string, any>> {
  try { return (await req.json()) ?? {}; } catch { return {}; }
}

export function handle(fn: (req: Request, ctx: any) => Promise<Response>) {
  return async (req: Request, ctx: any) => {
    try { return await fn(req, ctx); }
    catch (e: any) { console.error(e); return fail(e?.message ?? "Server error", 500); }
  };
}

export const int = (v: any) => (v === "" || v == null ? null : Math.round(Number(v)));
export const isDate = (v: any) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
