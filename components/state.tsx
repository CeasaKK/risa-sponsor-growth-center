"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";

interface Ctx { asOf: string; setAsOf: (v: string) => void; version: number; bump: () => void; toast: (m: string) => void }
const AppCtx = createContext<Ctx>({ asOf: "latest", setAsOf: () => {}, version: 0, bump: () => {}, toast: () => {} });
export const useApp = () => useContext(AppCtx);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [asOf, setAsOfState] = useState("latest");
  const [version, setVersion] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { try { const v = localStorage.getItem("gc.asOf"); if (v) setAsOfState(v); } catch {} }, []);
  const setAsOf = useCallback((v: string) => { setAsOfState(v); try { localStorage.setItem("gc.asOf", v); } catch {} }, []);
  const bump = useCallback(() => setVersion((x) => x + 1), []);
  const toast = useCallback((m: string) => { setMsg(m); setTimeout(() => setMsg(null), 2600); }, []);
  return (
    <AppCtx.Provider value={{ asOf, setAsOf, version, bump, toast }}>
      {children}
      {msg && <div className="toast" role="status">{msg}</div>}
    </AppCtx.Provider>
  );
}

export async function api<T = any>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
    body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error ?? `Request failed (${res.status})`);
  return data as T;
}

export function useSnapshot() {
  const { asOf, version } = useApp();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    api(`/api/snapshot?asOf=${encodeURIComponent(asOf)}`).then((d) => live && (setData(d), setError(null))).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [asOf, version]);
  return { data, error };
}

export const inr = (v: number | null | undefined) => (v == null ? "–" : `₹${Math.round(v).toLocaleString("en-IN")}`);
export const lakh = (v: number | null | undefined) => (v == null ? "–" : `₹${(v / 100000).toFixed(v % 100000 === 0 ? 0 : 1)}L`);
export const pct = (v: number | null | undefined) => (v == null ? "–" : `${Math.round(v * 1000) / 10}%`);
export const label = (s: string) => s?.replace(/_/g, " ");
