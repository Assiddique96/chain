import { useState } from "react";
import { api, useFetch } from "../api";
import { Alert, Badge, Button, Card, Confirm, Loading, Mono, PageHeader } from "../ui";

export default function Settings() {
  const { data: s, loading, reload } = useFetch<any>("/settings");
  const [confirm, setConfirm] = useState(false); const [msg, setMsg] = useState("");
  if (loading || !s) return <Loading />;
  const b = s.blockchain;
  const rows: [string, any][] = [
    ["Environment", s.environment], ["Evidence storage directory", <Mono>{s.storageDir}</Mono>], ["Maximum upload size", `${s.maxUploadMb} MB`], ["Allowed file types", s.allowedFileTypes.join(", ")],
    ["Session lifetime", s.sessionLifetime], ["Password hashing", s.passwordHashing], ["Evidence hash algorithm", s.hashAlgorithm], ["User accounts", s.users],
  ];
  const toggle = async () => { const r = await api.post("/settings/chain-fault", { enabled: !b.simulatedFault }); setMsg(r.simulatedFault ? "Simulated blockchain outage is ON. New on-chain writes will fail until you turn it off." : "Simulated outage is OFF."); reload(); };
  return (
    <>
      <PageHeader title="System settings" subtitle="Read-only view of the active configuration. Secrets are never displayed." />
      {msg && <div className="mb-3"><Alert tone="blue">{msg}</Alert></div>}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Application"><dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[190px_1fr]">{rows.map(([k, v]) => (<><dt className="text-slate-500">{k}</dt><dd>{v}</dd></>))}</dl></Card>
        <Card title="Blockchain">
          <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[190px_1fr]">
            <dt className="text-slate-500">Network</dt><dd>{b.network}</dd><dt className="text-slate-500">RPC endpoint</dt><dd><Mono>{b.rpcUrl}</Mono></dd>
            <dt className="text-slate-500">Status</dt><dd>{b.connected ? <Badge tone="green">connected</Badge> : <Badge tone="red">unavailable</Badge>}</dd>
            {b.connected && <><dt className="text-slate-500">Contract</dt><dd><Mono>{b.contractAddress}</Mono></dd><dt className="text-slate-500">Gateway signer</dt><dd><Mono>{b.gatewayAddress}</Mono></dd></>}
          </dl>
          {s.faultInjectionAvailable && (
            <div className="mt-4 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm">
              <div className="font-medium text-amber-900">Testing tool: simulate blockchain outage</div>
              <p className="mt-1 text-amber-800">Makes new on-chain writes fail on purpose so the failed-transaction handling and retry can be demonstrated. Disabled in production.</p>
              <Button className="mt-2" variant={b.simulatedFault ? "primary" : "secondary"} onClick={() => setConfirm(true)}>{b.simulatedFault ? "Turn simulation off" : "Turn simulation on"}</Button></div>)}
        </Card>
      </div>
      {confirm && <Confirm title="Simulated outage" confirmLabel="Confirm" message={b.simulatedFault ? "Resume normal blockchain writes?" : "New blockchain writes will fail until you turn this off. Use only for testing."} onConfirm={toggle} onClose={() => setConfirm(false)} />}
    </>
  );
}
