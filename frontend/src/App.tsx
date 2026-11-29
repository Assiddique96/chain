import { ReactNode, useState } from "react";
import { NavLink, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Bell, Boxes, ArrowLeftRight, FilePlus2, Files, FileText, FolderOpen, LayoutDashboard, LogOut, Menu, Microscope, ScrollText, Settings as Cog, ShieldCheck, Users as UsersIcon, Link2 } from "lucide-react";
import { AuthProvider, ROLE_LABEL, Role, useAuth } from "./auth";
import { api, useFetch } from "./api";
import { Loading, Modal, Empty, fmtDate } from "./ui";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Users from "./pages/Users";
import Cases from "./pages/Cases";
import EvidenceRegister from "./pages/EvidenceRegister";
import EvidenceList from "./pages/EvidenceList";
import EvidenceDetails from "./pages/EvidenceDetails";
import Transfers from "./pages/Transfers";
import Examinations from "./pages/Examinations";
import Verification from "./pages/Verification";
import Blockchain from "./pages/Blockchain";
import Audit from "./pages/Audit";
import Reports from "./pages/Reports";
import Settings from "./pages/Settings";

const ALL: Role[] = ["ADMIN", "INVESTIGATOR", "ANALYST", "AUDITOR"];
const NAV: { to: string; label: string; icon: any; roles: Role[] }[] = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, roles: ALL },
  { to: "/cases", label: "Cases", icon: FolderOpen, roles: ALL },
  { to: "/evidence/new", label: "Register evidence", icon: FilePlus2, roles: ["INVESTIGATOR"] },
  { to: "/evidence", label: "Evidence", icon: Files, roles: ALL },
  { to: "/transfers", label: "Transfers", icon: ArrowLeftRight, roles: ALL },
  { to: "/examinations", label: "Examinations", icon: Microscope, roles: ALL },
  { to: "/verification", label: "Integrity verification", icon: ShieldCheck, roles: ALL },
  { to: "/blockchain", label: "Blockchain explorer", icon: Boxes, roles: ["ADMIN", "AUDITOR"] },
  { to: "/audit", label: "Audit trail", icon: ScrollText, roles: ["ADMIN", "AUDITOR"] },
  { to: "/reports", label: "Reports", icon: FileText, roles: ALL },
  { to: "/users", label: "User management", icon: UsersIcon, roles: ["ADMIN"] },
  { to: "/settings", label: "System settings", icon: Cog, roles: ["ADMIN"] },
];

function Notifications({ onClose }: { onClose: () => void }) {
  const { data, loading } = useFetch<any>("/auth/notifications");
  return (
    <Modal title="Notifications" onClose={() => { api.post("/auth/notifications/read").catch(() => null); onClose(); }}>
      {loading ? <Loading /> : !data?.items.length ? <Empty>No notifications yet.</Empty> : (
        <ul className="divide-y divide-slate-100 text-sm">{data.items.map((n: any) => (
          <li key={n.id} className="py-2"><div className={n.read ? "text-slate-600" : "font-medium text-slate-900"}>{n.message}</div><div className="text-xs text-slate-400">{fmtDate(n.createdAt)}</div></li>))}</ul>)}
    </Modal>
  );
}

function Shell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [bell, setBell] = useState(false);
  const { data: n } = useFetch<any>("/auth/notifications");
  return (
    <div className="min-h-screen md:flex">
      <aside className={`${open ? "block" : "hidden"} fixed inset-y-0 left-0 z-40 w-64 bg-navy-800 text-slate-300 md:static md:block md:shrink-0`}>
        <div className="flex h-16 items-center gap-2 border-b border-white/10 px-5"><Link2 className="h-5 w-5 text-blue-400" /><span className="font-semibold tracking-wide text-white">FORENSIC-CHAIN NG</span></div>
        <nav className="space-y-0.5 p-3" aria-label="Main">
          {NAV.filter((i) => user && i.roles.includes(user.role)).map((i) => (
            <NavLink key={i.to} to={i.to} end={i.to === "/" || i.to === "/evidence"} onClick={() => setOpen(false)}
              className={({ isActive }) => `flex items-center gap-3 rounded-md px-3 py-2 text-sm ${isActive ? "bg-navy-600 text-white" : "hover:bg-navy-700 hover:text-white"}`}>
              <i.icon className="h-4 w-4" />{i.label}</NavLink>))}
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 md:px-6">
          <button className="md:hidden" onClick={() => setOpen(!open)} aria-label="Toggle menu"><Menu className="h-5 w-5" /></button>
          <div className="hidden text-xs text-slate-500 md:block">Research prototype - local development blockchain</div>
          <div className="flex items-center gap-4">
            <button onClick={() => setBell(true)} className="relative rounded p-1.5 hover:bg-slate-100" aria-label="Notifications">
              <Bell className="h-5 w-5 text-slate-600" />{n?.unread > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] text-white">{n.unread}</span>}</button>
            <div className="text-right leading-tight"><div className="text-sm font-medium">{user?.name}</div><div className="text-xs text-slate-500">{user && ROLE_LABEL[user.role]}</div></div>
            <button onClick={logout} className="rounded p-1.5 text-slate-600 hover:bg-slate-100" aria-label="Log out" title="Log out"><LogOut className="h-5 w-5" /></button>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 md:p-6">{children}</main>
      </div>
      {bell && <Notifications onClose={() => setBell(false)} />}
    </div>
  );
}

function Guard({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user } = useAuth();
  return user && roles.includes(user.role) ? <>{children}</> : <Navigate to="/" replace />;
}

function Routed() {
  const { user, ready } = useAuth();
  const loc = useLocation();
  if (!ready) return <Loading />;
  if (!user) return loc.pathname === "/login" ? <Login /> : <Navigate to="/login" replace />;
  return (
    <Shell>
      <Routes>
        <Route path="/login" element={<Navigate to="/" replace />} />
        <Route path="/" element={<Dashboard />} />
        <Route path="/cases" element={<Cases />} />
        <Route path="/evidence/new" element={<Guard roles={["INVESTIGATOR"]}><EvidenceRegister /></Guard>} />
        <Route path="/evidence" element={<EvidenceList />} />
        <Route path="/evidence/:id" element={<EvidenceDetails />} />
        <Route path="/transfers" element={<Transfers />} />
        <Route path="/examinations" element={<Examinations />} />
        <Route path="/verification" element={<Verification />} />
        <Route path="/blockchain" element={<Guard roles={["ADMIN", "AUDITOR"]}><Blockchain /></Guard>} />
        <Route path="/audit" element={<Guard roles={["ADMIN", "AUDITOR"]}><Audit /></Guard>} />
        <Route path="/reports" element={<Reports />} />
        <Route path="/users" element={<Guard roles={["ADMIN"]}><Users /></Guard>} />
        <Route path="/settings" element={<Guard roles={["ADMIN"]}><Settings /></Guard>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Shell>
  );
}

export default function App() { return <AuthProvider><Routed /></AuthProvider>; }
