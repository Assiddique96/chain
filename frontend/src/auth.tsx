import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { api } from "./api";

export type Role = "ADMIN" | "INVESTIGATOR" | "ANALYST" | "AUDITOR";
export interface User { id: string; name: string; email: string; role: Role }
const Ctx = createContext<{ user: User | null; ready: boolean; login: (e: string, p: string) => Promise<void>; logout: () => Promise<void> }>(null as any);
export const useAuth = () => useContext(Ctx);

export const ROLE_LABEL: Record<Role, string> = { ADMIN: "System Administrator", INVESTIGATOR: "Investigator", ANALYST: "Forensic Analyst", AUDITOR: "Supervisor / Auditor" };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => { api.get("/auth/me").then((r) => setUser(r.user)).catch(() => setUser(null)).finally(() => setReady(true)); }, []);
  const login = async (email: string, password: string) => { const r = await api.post("/auth/login", { email, password }); setUser(r.user); };
  const logout = async () => { await api.post("/auth/logout").catch(() => null); setUser(null); };
  return <Ctx.Provider value={{ user, ready, login, logout }}>{children}</Ctx.Provider>;
}
