import { FormEvent, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, useFetch } from "../api";
import { Alert, Button, Card, Empty, Field, Input, Loading, PageHeader, Select, Table, Td, Textarea, fmtDate } from "../ui";
import { useAuth } from "../auth";

const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

export default function Examinations() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const { data, loading, reload } = useFetch<any[]>("/examinations");
  const { data: evidence } = useFetch<any[]>("/evidence");
  const [evId, setEvId] = useState(params.get("evidence") ?? "");
  const [start, setStart] = useState(local(new Date(Date.now() - 3600000))); const [end, setEnd] = useState(local(new Date()));
  const [activities, setActivities] = useState(""); const [findings, setFindings] = useState(""); const [file, setFile] = useState<File | null>(null);
  const [msg, setMsg] = useState<{ tone: any; text: string } | null>(null); const [busy, setBusy] = useState(false);
  const mine = (evidence ?? []).filter((e) => e.currentCustodian.id === user!.id);

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg(null);
    try {
      const fd = new FormData();
      fd.append("startedAt", new Date(start).toISOString()); fd.append("endedAt", new Date(end).toISOString()); fd.append("activities", activities); fd.append("findings", findings);
      if (file) fd.append("file", file);
      const r = await api.form(`/evidence/${evId}/examinations`, fd);
      setMsg(r.blockchain.status === "CONFIRMED" ? { tone: "green", text: "Examination recorded and written to the blockchain." } : { tone: "amber", text: `Examination saved, blockchain status ${r.blockchain.status}. Retry from the evidence page.` });
      setActivities(""); setFindings(""); setFile(null); reload();
    } catch (err: any) { setMsg({ tone: "red", text: err.message }); } finally { setBusy(false); }
  };

  return (
    <>
      <PageHeader title="Examination records" subtitle="Examinations are additive records. The original evidence file is never modified." />
      {msg && <div className="mb-3"><Alert tone={msg.tone}>{msg.text}</Alert></div>}
      {user!.role === "ANALYST" && (
        <Card title="Record an examination" className="mb-4">
          <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2"><Field label="Evidence in your custody"><Select required value={evId} onChange={(e) => setEvId(e.target.value)}><option value="">Select evidence...</option>{mine.map((e) => <option key={e.id} value={e.id}>{e.evidenceCode} - {e.name}</option>)}</Select></Field></div>
            <Field label="Examination started"><Input type="datetime-local" required value={start} onChange={(e) => setStart(e.target.value)} /></Field>
            <Field label="Examination ended"><Input type="datetime-local" required value={end} onChange={(e) => setEnd(e.target.value)} /></Field>
            <div className="sm:col-span-2"><Field label="Examination activities"><Textarea required minLength={5} value={activities} onChange={(e) => setActivities(e.target.value)} /></Field></div>
            <div className="sm:col-span-2"><Field label="Findings and observations"><Textarea required value={findings} onChange={(e) => setFindings(e.target.value)} /></Field></div>
            <div className="sm:col-span-2"><Field label="Examination report (optional)" hint="Its SHA-256 is recorded on the blockchain."><input type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-2" /></Field></div>
            <div className="flex justify-end sm:col-span-2"><Button type="submit" loading={busy} disabled={!mine.length}>Save examination</Button></div>
          </form>
        </Card>)}
      <Card title="Recorded examinations">
        {loading ? <Loading /> : !data!.length ? <Empty>No examinations recorded yet.</Empty> : (
          <Table head={["Evidence", "Analyst", "Started", "Ended", "Activities", "Findings", "Report"]}>{data!.map((x) => (
            <tr key={x.id}><Td><Link className="text-blue-700 hover:underline" to={`/evidence/${x.evidence.id}`}>{x.evidence.evidenceCode}</Link></Td><Td>{x.analyst.name}</Td><Td className="text-xs">{fmtDate(x.startedAt)}</Td><Td className="text-xs">{fmtDate(x.endedAt)}</Td>
              <Td className="max-w-xs text-xs">{x.activities}</Td><Td className="max-w-xs text-xs">{x.findings}</Td><Td className="text-xs">{x.reportFile?.filename ?? "-"}</Td></tr>))}</Table>)}
      </Card>
    </>
  );
}
