import { useState } from "react";
import { Link } from "react-router-dom";
import { api, useFetch } from "../api";
import { Alert, Badge, Button, Card, Empty, Loading, Mono, PageHeader, Select, StatusBadge, Table, Td, TxLink, fmtDate } from "../ui";
import { useAuth } from "../auth";
import TxInspector from "./TxInspector";

export default function Blockchain() {
  const { user } = useAuth();
  const [status, setStatus] = useState("");
  const { data: net } = useFetch<any>("/blockchain/status");
  const { data, loading, error, reload } = useFetch<any[]>(`/blockchain/transactions${status ? `?status=${status}` : ""}`);
  const [inspect, setInspect] = useState<string | null>(null); const [msg, setMsg] = useState("");
  const retry = async (id: string) => { try { const r = await api.post(`/blockchain/transactions/${id}/retry`); setMsg(r.status === "CONFIRMED" ? "Transaction confirmed." : `Retry failed: ${r.error}`); reload(); } catch (e: any) { setMsg(e.message); } };

  return (
    <>
      <PageHeader title="Blockchain explorer" subtitle="Transactions submitted by the application to the local development blockchain." />
      <Card title="Network" className="mb-4">
        {!net ? <Loading /> : net.connected ? (
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            <div><dt className="text-slate-500">Network</dt><dd>{net.network}</dd></div><div><dt className="text-slate-500">Chain ID / latest block</dt><dd>{net.chainId} / {net.blockNumber}</dd></div>
            <div><dt className="text-slate-500">Contract address</dt><dd><Mono>{net.contractAddress}</Mono></dd></div><div><dt className="text-slate-500">Gateway signer (authorised recorder)</dt><dd><Mono>{net.gatewayAddress}</Mono> {net.gatewayAuthorised ? <Badge tone="green">authorised</Badge> : <Badge tone="red">not authorised</Badge>}</dd></div>
            <div><dt className="text-slate-500">Events recorded on-chain</dt><dd>{net.totalOnChainEvents}</dd></div>{net.simulatedFault && <div><Badge tone="amber">simulated fault active</Badge></div>}
          </dl>) : <Alert>Node unavailable: {net.error}</Alert>}
      </Card>
      {msg && <div className="mb-3"><Alert tone="blue">{msg}</Alert></div>}
      <Card title="Transactions" actions={<Select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)} className="!w-40"><option value="">All</option><option value="CONFIRMED">Confirmed</option><option value="PENDING">Pending</option><option value="FAILED">Failed</option></Select>}>
        {loading ? <Loading /> : error ? <Alert>{error}</Alert> : !data!.length ? <Empty>No transactions yet.</Empty> : (
          <Table head={["Time", "Function", "Evidence", "Status", "Transaction", "Block", "Confirm (ms)", "Attempts", ""]}>{data!.map((t) => {
            const ev = t.custodyEvents[0]?.evidence;
            return (<tr key={t.id}><Td className="text-xs">{fmtDate(t.createdAt)}</Td><Td className="text-xs">{t.kind}</Td><Td>{ev ? <Link className="text-blue-700 hover:underline" to={`/evidence/${ev.id}`}>{ev.evidenceCode}</Link> : "-"}</Td>
              <Td><StatusBadge value={t.status} />{t.error && <div className="mt-1 max-w-xs text-xs text-red-700">{t.error}</div>}</Td><Td><TxLink hash={t.txHash} onInspect={setInspect} /></Td><Td>{t.blockNumber ?? "-"}</Td><Td>{t.confirmationMs ?? "-"}</Td><Td>{t.attempts}</Td>
              <Td>{t.status === "FAILED" && user!.role === "ADMIN" && <Button variant="secondary" onClick={() => retry(t.id)}>Retry</Button>}</Td></tr>);
          })}</Table>)}
      </Card>
      {inspect && <TxInspector hash={inspect} onClose={() => setInspect(null)} />}
    </>
  );
}
