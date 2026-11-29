import { useCallback, useEffect, useState } from "react";

export class ApiError extends Error { constructor(public status: number, message: string, public details?: any) { super(message); } }

async function request(method: string, url: string, body?: any, isForm = false) {
  const res = await fetch(`/api${url}`, {
    method, credentials: "include",
    headers: body && !isForm ? { "Content-Type": "application/json" } : undefined,
    body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const detail = Array.isArray(data?.details) ? data.details.map((d: any) => `${d.field}: ${d.message}`).join("; ") : "";
    throw new ApiError(res.status, [data?.error ?? `Request failed (${res.status})`, detail].filter(Boolean).join(" - "), data?.details);
  }
  return data;
}
export const api = {
  get: (u: string) => request("GET", u),
  post: (u: string, b?: any) => request("POST", u, b ?? {}),
  patch: (u: string, b: any) => request("PATCH", u, b),
  form: (u: string, f: FormData) => request("POST", u, f, true),
};

/** Downloads a binary response (reports, evidence file) and surfaces server errors to the user. */
export async function download(url: string, fallbackName: string) {
  const res = await fetch(`/api${url}`, { credentials: "include" });
  if (!res.ok) { const d = await res.json().catch(() => null); throw new ApiError(res.status, d?.error ?? "Download failed"); }
  const cd = res.headers.get("Content-Disposition") ?? "";
  const name = /filename="([^"]+)"/.exec(cd)?.[1] ?? fallbackName;
  const blob = await res.blob();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  URL.revokeObjectURL(a.href);
}

export function useFetch<T = any>(url: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    if (!url) return;
    setLoading(true); setError("");
    try { setData(await api.get(url)); } catch (e: any) { setError(e.message); } finally { setLoading(false); }
  }, [url]);
  useEffect(() => { load(); }, [load]);
  return { data, error, loading, reload: load };
}
