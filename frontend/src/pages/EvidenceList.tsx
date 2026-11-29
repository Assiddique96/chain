import { useState } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { useFetch } from "../api";
import { Alert, Card, Empty, Input, Loading, PageHeader, Select, StatusBadge, Table, Td, fmtDate, shortHash } from "../ui";

export default function EvidenceList() {
  const [q, setQ] = useState(""); const [status, setStatus] = useState("");
  const qs = new URLSearchParams({ ...(q ? { q } : {}), ...(status ? { status } : {}) }).toString();
  const { data, loading, error } = useFetch<any[]>(`/evidence${qs ? `?${qs}` : ""}`);
  return (
    <>
      <PageHeader title="Evidence" subtitle="Evidence items you are authorised to see." />
      <Card>
        <div className="mb-3 flex flex-wrap gap-2">
          <div className="relative min-w-60 flex-1"><Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" /><Input aria-label="Search evidence" className="!pl-9" placeholder="Search by ID, name, file or case reference" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <Select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)} className="!w-48"><option value="">All statuses</option>
            {["REGISTERED", "IN_TRANSIT", "UNDER_EXAMINATION", "FLAGGED"].map((s) => <option key={s} value={s}>{s.replace(/_/g, " ").toLowerCase()}</option>)}</Select>
        </div>
        {loading ? <Loading /> : error ? <Alert>{error}</Alert> : !data!.length ? <Empty>No evidence found.</Empty> : (
          <Table head={["Evidence ID", "Name", "Case", "Category", "Custodian", "Status", "SHA-256", "Registered"]}>{data!.map((e) => (
            <tr key={e.id}><Td><Link className="font-medium text-blue-700 hover:underline" to={`/evidence/${e.id}`}>{e.evidenceCode}</Link></Td><Td>{e.name}</Td><Td>{e.case.reference}</Td><Td>{e.category}</Td>
              <Td>{e.currentCustodian.name}</Td><Td><StatusBadge value={e.status} /></Td><Td className="font-mono text-xs">{shortHash(e.sha256, 8)}</Td><Td className="text-xs">{fmtDate(e.registeredAt)}</Td></tr>))}</Table>)}
      </Card>
    </>
  );
}
