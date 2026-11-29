import { FormEvent, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";
import { api, useFetch } from "../api";
import { Alert, Button, Card, Field, Input, Mono, PageHeader, Select, StatusBadge, Textarea } from "../ui";

const CATEGORIES = ["Log file", "Disk image", "Document", "Image / photo", "Email", "Network capture", "Mobile device data", "Other"];

export default function EvidenceRegister() {
  const { data: cases } = useFetch<any[]>("/cases");
  const open = (cases ?? []).filter((c) => c.status === "OPEN");
  const [f, setF] = useState<any>({ caseId: "", name: "", description: "", category: "Log file", collectionLocation: "", collectedAt: "", collectingOfficer: "", collectionMethod: "", sourceDescription: "" });
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(""); const [done, setDone] = useState<any>(null);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault(); if (!file) return setErr("Select an evidence file."); setErr(""); setBusy(true);
    try {
      const fd = new FormData();
      Object.entries(f).forEach(([k, v]) => fd.append(k, k === "collectedAt" ? new Date(v as string).toISOString() : (v as string)));
      fd.append("file", file);
      setDone(await api.form("/evidence", fd));
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };

  if (done) {
    const b = done.blockchain;
    return (
      <>
        <PageHeader title="Registration complete" />
        <Card>
          <div className="flex items-start gap-3"><CheckCircle2 className="mt-0.5 h-6 w-6 text-emerald-600" />
            <div className="space-y-3 text-sm">
              <div><div className="text-slate-500">Evidence ID</div><div className="text-lg font-semibold">{done.evidence.evidenceCode}</div></div>
              <div><div className="text-slate-500">Initial SHA-256</div><Mono>{done.sha256}</Mono></div>
              <div><div className="text-slate-500">Blockchain record</div><div className="flex items-center gap-2"><StatusBadge value={b.status} />{b.txHash && <Mono>{b.txHash}</Mono>}</div>
                {b.confirmationMs != null && <div className="text-xs text-slate-500">Block {b.blockNumber}, confirmed in {b.confirmationMs} ms</div>}</div>
              {b.status === "FAILED" && <Alert tone="amber">The evidence was saved, but the blockchain transaction failed ({b.error}). It is NOT recorded on-chain yet. Retry it from the evidence page.</Alert>}
              <div className="flex gap-2 pt-2"><Link to={`/evidence/${done.evidence.id}`}><Button>Open evidence record</Button></Link><Button variant="secondary" onClick={() => { setDone(null); setFile(null); }}>Register another</Button></div>
            </div></div>
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Register evidence" subtitle="The file is hashed (SHA-256), stored off-chain, and its hash is recorded on the blockchain." />
      <form onSubmit={submit}>
        <Card className="max-w-4xl">
          <div className="grid gap-4 sm:grid-cols-2">
            {err && <div className="sm:col-span-2"><Alert>{err}</Alert></div>}
            <div className="sm:col-span-2"><Field label="Investigation" hint={open.length ? undefined : "No open case available. Create a case first."}>
              <Select required value={f.caseId} onChange={set("caseId")}><option value="">Select a case...</option>{open.map((c) => <option key={c.id} value={c.id}>{c.reference} - {c.title}</option>)}</Select></Field></div>
            <Field label="Evidence name"><Input required value={f.name} onChange={set("name")} /></Field>
            <Field label="Evidence category"><Select value={f.category} onChange={set("category")}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</Select></Field>
            <div className="sm:col-span-2"><Field label="Description"><Textarea required value={f.description} onChange={set("description")} /></Field></div>
            <Field label="Collection location"><Input required value={f.collectionLocation} onChange={set("collectionLocation")} /></Field>
            <Field label="Collection date and time"><Input type="datetime-local" required value={f.collectedAt} onChange={set("collectedAt")} /></Field>
            <Field label="Collecting officer"><Input required value={f.collectingOfficer} onChange={set("collectingOfficer")} /></Field>
            <Field label="Collection method"><Input required value={f.collectionMethod} onChange={set("collectionMethod")} placeholder="e.g. Forensic image, log export" /></Field>
            <div className="sm:col-span-2"><Field label="Device or source description"><Input required value={f.sourceDescription} onChange={set("sourceDescription")} /></Field></div>
            <div className="sm:col-span-2"><Field label="Evidence file" hint="Use synthetic files only. Maximum 10 MB. Allowed: txt, log, csv, json, eml, pdf, png, jpg, zip, docx, xlsx, bin, img, pcap.">
              <input type="file" required onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm" /></Field></div>
            <div className="flex justify-end sm:col-span-2"><Button type="submit" loading={busy} disabled={!open.length}>Register evidence</Button></div>
          </div>
        </Card>
      </form>
    </>
  );
}
