import { FormEvent, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import { api, useFetch } from "../api";
import { Alert, Button, Card, Empty, Field, Loading, Mono, PageHeader, Select, StatusBadge, Table, Td, fmtDate } from "../ui";
import { useAuth } from "../auth";

const EXPLAIN: Record<string, [string, string]> = {
  VERIFIED: ["green", "The calculated hash matches the originally registered hash and the blockchain record."],
  INTEGRITY_MISMATCH: ["red", "The calculated hash differs from the originally registered hash. A security audit event was created. Nothing was repaired or overwritten."],
  RECORD_INCONSISTENCY: ["red", "The database hash and the blockchain-recorded hash do not agree. A security audit event was created."],
  VERIFICATION_UNAVAILABLE: ["amber", "The file or the blockchain record could not be retrieved, so verification could not be completed."],
};

export default function Verification() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const { data: hist, loading, reload } = useFetch<any[]>("/verifications");
  const { data: evidence } = useFetch<any[]>("/evidence");
  const [evId, setEvId] = useState(params.get("evidence") ?? ""); const [file, setFile] = useState<File | null>(null);
  const [res, setRes] = useState<any>(null); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const canRun = user!.role === "ANALYST" || user!.role === "AUDITOR";

  const run = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(""); setRes(null);
    try { const fd = new FormData(); if (file) fd.append("file", file); setRes(await api.form(`/evidence/${evId}/verify`, fd)); reload(); }
    catch (er: any) { setErr(er.message); } finally { setBusy(false); }
  };
  const [tone, text] = res ? EXPLAIN[res.result] : ["gray", ""];

  return (
    <>
      <PageHeader title="Integrity verification" subtitle="Recalculates SHA-256 and compares it with the registered hash and the blockchain record." />
      {canRun && (
        <Card title="Run verification" className="mb-4">
          <form onSubmit={run} className="grid gap-3 sm:grid-cols-2">
            {err && <div className="sm:col-span-2"><Alert>{err}</Alert></div>}
            <Field label="Evidence"><Select required value={evId} onChange={(e) => setEvId(e.target.value)}><option value="">Select evidence...</option>{(evidence ?? []).map((e) => <option key={e.id} value={e.id}>{e.evidenceCode} - {e.name}</option>)}</Select></Field>
            <Field label="Check a copy instead (optional)" hint="Leave empty to verify the stored file. A submitted copy is only hashed; it is never stored."><input type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-2" /></Field>
            <div className="flex justify-end sm:col-span-2"><Button type="submit" loading={busy}><ShieldCheck className="h-4 w-4" />Verify integrity</Button></div>
          </form>
        </Card>)}
      {res && (
        <Card title={<span className="flex items-center gap-2">Result <StatusBadge value={res.result} /></span>} className="mb-4">
          <div className="mb-3"><Alert tone={tone as any}>{text}</Alert></div>
          <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[190px_1fr]">
            {[["Evidence", res.evidenceCode], ["Original hash", res.originalHash], ["Current hash", res.currentHash ?? "unavailable"], ["Blockchain-recorded hash", res.chainHash ?? "unavailable"],
              ["Registration transaction", res.chainTxHash ?? "-"], ["Source checked", res.source === "STORED_FILE" ? "Stored evidence file" : "Submitted copy"], ["Verified at", fmtDate(res.createdAt)], ["Verified by", res.verifiedBy], ["Verification record on-chain", `${res.blockchainTransaction.status}${res.blockchainTransaction.txHash ? " - " + res.blockchainTransaction.txHash : ""}`]]
              .map(([k, v]) => (<><dt className="text-slate-500">{k}</dt><dd><Mono>{String(v)}</Mono></dd></>))}
          </dl>
        </Card>)}
      <Card title="Verification history">
        {loading ? <Loading /> : !hist!.length ? <Empty>No verifications have been run yet.</Empty> : (
          <Table head={["When", "Evidence", "Result", "Source", "Verified by", "Duration"]}>{hist!.map((v) => (
            <tr key={v.id}><Td className="text-xs">{fmtDate(v.createdAt)}</Td><Td><Link className="text-blue-700 hover:underline" to={`/evidence/${v.evidence.id}`}>{v.evidence.evidenceCode}</Link></Td><Td><StatusBadge value={v.result} /></Td>
              <Td className="text-xs">{v.source === "STORED_FILE" ? "Stored file" : "Submitted copy"}</Td><Td>{v.verifiedBy.name}</Td><Td className="text-xs">{v.durationMs ?? "-"} ms</Td></tr>))}</Table>)}
      </Card>
    </>
  );
}
