import { FormEvent, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Link } from "react-router-dom";
import { api, useFetch } from "../api";
import { Alert, Button, Card, Confirm, Empty, Field, Loading, PageHeader, Select, StatusBadge, Table, Td, Textarea, fmtDate } from "../ui";
import { useAuth } from "../auth";

export default function Transfers() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const { data: transfers, loading, reload } = useFetch<any[]>("/transfers");
  const { data: evidence, reload: reloadEv } = useFetch<any[]>("/evidence");
  const { data: people } = useFetch<any[]>("/users/directory");
  const [evId, setEvId] = useState(params.get("evidence") ?? ""); const [toId, setToId] = useState(""); const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<{ tone: any; text: string } | null>(null);
  const [respond, setRespond] = useState<{ t: any; decision: "ACCEPT" | "REJECT" } | null>(null); const [note, setNote] = useState("");

  const mine = (evidence ?? []).filter((e) => e.currentCustodian.id === user!.id && e.status !== "IN_TRANSIT");
  const incoming = (transfers ?? []).filter((t) => t.status === "PENDING" && t.to.id === user!.id);
  const refresh = () => { reload(); reloadEv(); };

  const initiate = async (e: FormEvent) => {
    e.preventDefault(); setMsg(null);
    try {
      const r = await api.post(`/evidence/${evId}/transfer`, { toId, reason });
      setMsg(r.blockchain.status === "CONFIRMED" ? { tone: "green", text: `Transfer requested and recorded on the blockchain (${r.blockchain.confirmationMs} ms).` } : { tone: "amber", text: `Transfer saved, but the blockchain record is ${r.blockchain.status}: ${r.blockchain.error ?? ""} Retry it from the evidence page.` });
      setEvId(""); setToId(""); setReason(""); refresh();
    } catch (err: any) { setMsg({ tone: "red", text: err.message }); }
  };
  const answer = async () => {
    try { const r = await api.post(`/transfers/${respond!.t.id}/respond`, { decision: respond!.decision, note }); setMsg({ tone: "green", text: `Transfer ${r.status.toLowerCase()} and recorded on the blockchain.` }); setNote(""); refresh(); }
    catch (err: any) { setMsg({ tone: "red", text: err.message }); }
  };

  return (
    <>
      <PageHeader title="Evidence transfers" subtitle="Custody changes only after the receiving officer accepts and the blockchain record is written." />
      {msg && <div className="mb-3"><Alert tone={msg.tone}>{msg.text}</Alert></div>}
      {incoming.length > 0 && (
        <Card title="Awaiting your response" className="mb-4">
          <Table head={["Evidence", "From", "Reason", "Requested", ""]}>{incoming.map((t) => (
            <tr key={t.id}><Td><Link className="text-blue-700 hover:underline" to={`/evidence/${t.evidenceId}`}>{t.evidence.evidenceCode}</Link><div className="text-xs text-slate-500">{t.evidence.name}</div></Td><Td>{t.from.name}</Td><Td className="text-xs">{t.reason}</Td><Td className="text-xs">{fmtDate(t.createdAt)}</Td>
              <Td><div className="flex gap-2"><Button onClick={() => setRespond({ t, decision: "ACCEPT" })}>Review and accept</Button><Button variant="secondary" onClick={() => setRespond({ t, decision: "REJECT" })}>Reject</Button></div></Td></tr>))}</Table>
        </Card>)}
      {user!.role === "INVESTIGATOR" && (
        <Card title="Initiate a transfer" className="mb-4">
          <form onSubmit={initiate} className="grid gap-3 sm:grid-cols-2">
            <Field label="Evidence (you are custodian)"><Select required value={evId} onChange={(e) => setEvId(e.target.value)}><option value="">Select evidence...</option>{mine.map((e) => <option key={e.id} value={e.id}>{e.evidenceCode} - {e.name}</option>)}</Select></Field>
            <Field label="Receiving officer or analyst"><Select required value={toId} onChange={(e) => setToId(e.target.value)}><option value="">Select recipient...</option>{(people ?? []).filter((p) => (p.role === "ANALYST" || p.role === "INVESTIGATOR") && p.id !== user!.id).map((p) => <option key={p.id} value={p.id}>{p.name} ({p.role.toLowerCase()})</option>)}</Select></Field>
            <div className="sm:col-span-2"><Field label="Reason for transfer"><Textarea required minLength={5} value={reason} onChange={(e) => setReason(e.target.value)} /></Field></div>
            <div className="flex justify-end sm:col-span-2"><Button type="submit" disabled={!mine.length}>Request transfer</Button></div>
          </form>
        </Card>)}
      <Card title="Transfer history">
        {loading ? <Loading /> : !transfers!.length ? <Empty>No transfers yet.</Empty> : (
          <Table head={["Evidence", "From", "To", "Status", "Requested", "Responded", "Reason"]}>{transfers!.map((t) => (
            <tr key={t.id}><Td><Link className="text-blue-700 hover:underline" to={`/evidence/${t.evidenceId}`}>{t.evidence.evidenceCode}</Link></Td><Td>{t.from.name}</Td><Td>{t.to.name}</Td><Td><StatusBadge value={t.status} /></Td>
              <Td className="text-xs">{fmtDate(t.createdAt)}</Td><Td className="text-xs">{fmtDate(t.respondedAt)}</Td><Td className="text-xs">{t.reason}</Td></tr>))}</Table>)}
      </Card>
      {respond && <Confirm title={respond.decision === "ACCEPT" ? "Accept transfer" : "Reject transfer"} danger={respond.decision === "REJECT"} confirmLabel={respond.decision === "ACCEPT" ? "Accept custody" : "Reject transfer"}
        message={<div className="space-y-3"><p>{respond.decision === "ACCEPT" ? `You will become the custodian of ${respond.t.evidence.evidenceCode}. This is recorded permanently on the blockchain.` : "The sender keeps custody. The rejection is recorded on the blockchain."}</p>
          <Field label="Note (optional)"><Textarea value={note} onChange={(e) => setNote(e.target.value)} /></Field></div>} onConfirm={answer} onClose={() => setRespond(null)} />}
    </>
  );
}
