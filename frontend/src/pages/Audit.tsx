import { useState } from "react";
import { useFetch } from "../api";
import { Alert, Card, Empty, Input, Loading, PageHeader, Select, StatusBadge, Table, Td, fmtDate } from "../ui";

export default function Audit() {
  const [q, setQ] = useState(""); const [severity, setSeverity] = useState("");
  const qs = new URLSearchParams({ ...(q ? { q } : {}), ...(severity ? { severity } : {}) }).toString();
  const { data, loading, error } = useFetch<any[]>(`/audit${qs ? `?${qs}` : ""}`);
  return (
    <>
      <PageHeader title="Audit trail" subtitle="Security-relevant actions across the system (latest 300)." />
      <Card>
        <div className="mb-3 flex flex-wrap gap-2"><Input aria-label="Search audit trail" className="!w-64" placeholder="Search action or entity" value={q} onChange={(e) => setQ(e.target.value)} />
          <Select aria-label="Severity" className="!w-40" value={severity} onChange={(e) => setSeverity(e.target.value)}><option value="">All severities</option><option value="INFO">Info</option><option value="WARNING">Warning</option><option value="CRITICAL">Critical</option></Select></div>
        {loading ? <Loading /> : error ? <Alert>{error}</Alert> : !data!.length ? <Empty>No audit records match.</Empty> : (
          <Table head={["Time", "User", "Action", "Entity", "Severity", "Details", "IP"]}>{data!.map((a) => (
            <tr key={a.id}><Td className="whitespace-nowrap text-xs">{fmtDate(a.createdAt)}</Td><Td>{a.actor ? `${a.actor.name}` : "-"}<div className="text-xs text-slate-500">{a.actor?.role.toLowerCase()}</div></Td><Td className="text-xs font-medium">{a.action}</Td>
              <Td className="text-xs">{a.entity}{a.entityId ? ` ${String(a.entityId).slice(0, 8)}` : ""}</Td><Td><StatusBadge value={a.severity} /></Td><Td className="max-w-sm break-all text-xs text-slate-600">{a.details ? JSON.stringify(a.details) : ""}</Td><Td className="text-xs">{a.ip ?? "-"}</Td></tr>))}</Table>)}
      </Card>
    </>
  );
}
