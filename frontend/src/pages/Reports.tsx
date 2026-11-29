import { useState } from "react";
import { FileText } from "lucide-react";
import { Link } from "react-router-dom";
import { download, useFetch } from "../api";
import { Alert, Button, Card, Empty, Loading, PageHeader, StatusBadge, Table, Td } from "../ui";

export default function Reports() {
  const { data, loading, error } = useFetch<any[]>("/evidence");
  const [msg, setMsg] = useState<{ tone: any; text: string } | null>(null); const [busy, setBusy] = useState("");
  const get = async (e: any, kind: "custody" | "integrity") => {
    setBusy(e.id + kind); setMsg(null);
    try { await download(`/reports/evidence/${e.id}/${kind}`, `${e.evidenceCode}-${kind}.pdf`); setMsg({ tone: "green", text: `Report for ${e.evidenceCode} generated. Its SHA-256 was recorded in the custody history.` }); }
    catch (er: any) { setMsg({ tone: "red", text: er.message }); } finally { setBusy(""); }
  };
  return (
    <>
      <PageHeader title="Reports" subtitle="PDF reports for forensic documentation. They describe technical integrity checks and do not establish legal admissibility." />
      {msg && <div className="mb-3"><Alert tone={msg.tone}>{msg.text}</Alert></div>}
      <Card>
        {loading ? <Loading /> : error ? <Alert>{error}</Alert> : !data!.length ? <Empty>No evidence available for reporting.</Empty> : (
          <Table head={["Evidence", "Name", "Case", "Status", "Reports"]}>{data!.map((e) => (
            <tr key={e.id}><Td><Link className="text-blue-700 hover:underline" to={`/evidence/${e.id}`}>{e.evidenceCode}</Link></Td><Td>{e.name}</Td><Td>{e.case.reference}</Td><Td><StatusBadge value={e.status} /></Td>
              <Td><div className="flex flex-wrap gap-2"><Button variant="secondary" loading={busy === e.id + "custody"} onClick={() => get(e, "custody")}><FileText className="h-4 w-4" />Chain of custody</Button>
                <Button variant="secondary" loading={busy === e.id + "integrity"} onClick={() => get(e, "integrity")}><FileText className="h-4 w-4" />Integrity</Button></div></Td></tr>))}</Table>)}
      </Card>
    </>
  );
}
