import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Download, FileText, RefreshCw, ShieldCheck, Send, Microscope } from "lucide-react";
import { api, download, useFetch } from "../api";
import { Alert, Button, Card, Confirm, Empty, Loading, Mono, PageHeader, StatusBadge, Table, Td, TxLink, fmtDate } from "../ui";
import { useAuth } from "../auth";
import TxInspector from "./TxInspector";

const DOT: Record<string, string> = { REGISTERED: "bg-blue-600", TRANSFER_INITIATED: "bg-amber-500", TRANSFER_ACCEPTED: "bg-emerald-600", TRANSFER_REJECTED: "bg-red-600", EXAMINATION: "bg-cyan-600", VERIFICATION: "bg-violet-600", ACCESS: "bg-slate-500", REPORT: "bg-slate-500", DISPOSITION: "bg-slate-800" };

export default function EvidenceDetails() {
  const { id } = useParams();
  const { user } = useAuth();
  const { data: ev, loading, error, reload } = useFetch<any>(`/evidence/${id}`);
  const { data: hist, reload: reloadHist } = useFetch<any>(`/evidence/${id}/custody`);
  const [inspect, setInspect] = useState<string | null>(null);
  const [confirmDl, setConfirmDl] = useState(false);
  const [msg, setMsg] = useState<{ tone: any; text: string } | null>(null);

  if (loading) return <Loading />;
  if (error || !ev) return <Alert>{error || "Evidence not found"}</Alert>;
  const isCustodian = ev.currentCustodian.id === user!.id;
  const last = ev.verifications[0];
  const regEvent = hist?.events.find((e: any) => e.type === "REGISTERED");
  const wrap = async (fn: () => Promise<any>, ok: string) => { try { await fn(); setMsg({ tone: "green", text: ok }); } catch (e: any) { setMsg({ tone: "red", text: e.message }); } };
  const retry = async (txId: string) => wrap(async () => { const r = await api.post(`/blockchain/transactions/${txId}/retry`); if (r.status !== "CONFIRMED") throw new Error(`Retry failed: ${r.error}`); reloadHist(); reload(); }, "Transaction confirmed on the blockchain.");

  const meta: [string, any][] = [
    ["Case", `${ev.case.reference} - ${ev.case.title}`], ["Category", ev.category], ["Original filename", ev.originalFilename], ["File type", ev.fileType], ["File size", `${ev.fileSize.toLocaleString()} bytes`],
    ["Collection location", ev.collectionLocation], ["Collected", fmtDate(ev.collectedAt)], ["Collecting officer", ev.collectingOfficer], ["Collection method", ev.collectionMethod],
    ["Source", ev.sourceDescription], ["Registered", `${fmtDate(ev.registeredAt)} by ${ev.registeredBy.name}`], ["Current custodian", `${ev.currentCustodian.name} (${ev.currentCustodian.role.toLowerCase()})`], ["Storage reference", ev.storageRef],
  ];

  return (
    <>
      <PageHeader title={`${ev.evidenceCode} - ${ev.name}`} subtitle={ev.description}
        actions={<div className="flex flex-wrap gap-2">
          {user!.role === "INVESTIGATOR" && isCustodian && ev.status !== "IN_TRANSIT" && <Link to={`/transfers?evidence=${ev.id}`}><Button variant="secondary"><Send className="h-4 w-4" />Transfer</Button></Link>}
          {user!.role === "ANALYST" && isCustodian && <Link to={`/examinations?evidence=${ev.id}`}><Button variant="secondary"><Microscope className="h-4 w-4" />Record examination</Button></Link>}
          {(user!.role === "ANALYST" || user!.role === "AUDITOR") && <Link to={`/verification?evidence=${ev.id}`}><Button variant="secondary"><ShieldCheck className="h-4 w-4" />Verify integrity</Button></Link>}
          {user!.role !== "ADMIN" && <Button variant="secondary" onClick={() => setConfirmDl(true)}><Download className="h-4 w-4" />Download file</Button>}
          <Button variant="secondary" onClick={() => wrap(() => download(`/reports/evidence/${ev.id}/custody`, "custody.pdf"), "Chain-of-custody report downloaded.")}><FileText className="h-4 w-4" />Custody report</Button>
          <Button variant="secondary" onClick={() => wrap(() => download(`/reports/evidence/${ev.id}/integrity`, "integrity.pdf"), "Integrity report downloaded.")}><FileText className="h-4 w-4" />Integrity report</Button>
        </div>} />
      {msg && <div className="mb-3"><Alert tone={msg.tone}>{msg.text}</Alert></div>}
      {ev.status === "FLAGGED" && <div className="mb-3"><Alert>This evidence was flagged after an integrity check failed. The original hash has been preserved. See the verification record and audit trail.</Alert></div>}
      {regEvent && regEvent.chain?.status !== "CONFIRMED" && <div className="mb-3"><Alert tone="amber">The registration is not confirmed on the blockchain (status: {regEvent.chain?.status}). Use Retry in the custody timeline.</Alert></div>}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Evidence details" className="lg:col-span-2">
          <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[170px_1fr]">{meta.map(([k, v]) => (<><dt className="text-slate-500">{k}</dt><dd className="break-words">{v}</dd></>))}</dl>
        </Card>
        <div className="space-y-4">
          <Card title="Status"><div className="flex items-center gap-2"><StatusBadge value={ev.status} /></div></Card>
          <Card title="Integrity">
            <div className="space-y-2 text-sm"><div className="text-slate-500">Original SHA-256 (immutable)</div><Mono>{ev.sha256}</Mono>
              <div className="pt-2 text-slate-500">Latest verification</div>
              {last ? <div><StatusBadge value={last.result} /><div className="mt-1 text-xs text-slate-500">{fmtDate(last.createdAt)} by {last.verifiedBy.name}</div></div> : <div className="text-slate-500">Not verified yet</div>}</div>
          </Card>
        </div>
      </div>

      <Card title="Chain-of-custody timeline" className="mt-4" actions={<Button variant="secondary" onClick={reloadHist}><RefreshCw className="h-4 w-4" />Refresh</Button>}>
        {!hist ? <Loading /> : !hist.events.length ? <Empty>No events recorded.</Empty> : (
          <ol className="relative ml-2 border-l border-slate-200">{hist.events.map((e: any) => (
            <li key={e.id} className="mb-5 ml-5">
              <span className={`absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full ring-4 ring-white ${DOT[e.type] ?? "bg-slate-400"}`} />
              <div className="flex flex-wrap items-center gap-2"><StatusBadge value={e.type} /><span className="text-xs text-slate-500">{fmtDate(e.createdAt)}</span>
                <span className="text-xs text-slate-500">by {e.actor.name} ({e.actor.role.toLowerCase()})</span></div>
              <p className="mt-1 text-sm">{e.description}</p>
              {(e.previousCustodian || e.newCustodian) && <p className="text-xs text-slate-500">Custody: {e.previousCustodian ?? "-"} to {e.newCustodian ?? "-"}</p>}
              {e.evidenceHash && <p className="text-xs text-slate-500">Hash: <Mono>{e.evidenceHash}</Mono></p>}
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs"><span className="text-slate-500">Blockchain:</span><StatusBadge value={e.chain?.status} /><TxLink hash={e.chain?.txHash} onInspect={setInspect} />
                {e.chain?.blockNumber != null && <span className="text-slate-500">block {e.chain.blockNumber}</span>}
                <span className="text-slate-500">On-chain check:</span><StatusBadge value={e.verification} />
                {e.chain?.status === "FAILED" && <Button variant="secondary" className="!px-2 !py-1 text-xs" onClick={() => retry(e.chain.id)}>Retry transaction</Button>}</div>
              {e.chain?.error && <p className="mt-1 text-xs text-red-700">{e.chain.error}</p>}
            </li>))}</ol>)}
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Transfers">{!ev.transfers.length ? <Empty>No transfers.</Empty> : (
          <Table head={["When", "From", "To", "Status", "Reason"]}>{ev.transfers.map((t: any) => (<tr key={t.id}><Td className="text-xs">{fmtDate(t.createdAt)}</Td><Td>{t.from.name}</Td><Td>{t.to.name}</Td><Td><StatusBadge value={t.status} /></Td><Td className="text-xs">{t.reason}</Td></tr>))}</Table>)}</Card>
        <Card title="Examinations">{!ev.examinations.length ? <Empty>No examinations recorded.</Empty> : (
          <Table head={["Analyst", "Period", "Activities and findings"]}>{ev.examinations.map((x: any) => (<tr key={x.id}><Td>{x.analyst.name}</Td><Td className="text-xs">{fmtDate(x.startedAt)}<br />to {fmtDate(x.endedAt)}</Td><Td className="text-xs"><b>Activities:</b> {x.activities}<br /><b>Findings:</b> {x.findings}</Td></tr>))}</Table>)}</Card>
      </div>

      {inspect && <TxInspector hash={inspect} onClose={() => setInspect(null)} />}
      {confirmDl && <Confirm title="Download evidence file" confirmLabel="Download and log access" message="Downloading creates an access record on the blockchain and in the audit trail. The stored original is not modified."
        onConfirm={() => wrap(() => download(`/evidence/${ev.id}/file`, ev.originalFilename), "Evidence file downloaded. Access has been logged.")} onClose={() => setConfirmDl(false)} />}
    </>
  );
}
