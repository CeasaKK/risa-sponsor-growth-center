"use client";
import { useEffect, useState } from "react";
import { api, useApp } from "./state";

export function useMeta() {
  const { version } = useApp();
  const [meta, setMeta] = useState<any>(null);
  useEffect(() => { api("/api/meta").then(setMeta).catch(() => {}); }, [version]);
  return meta;
}
