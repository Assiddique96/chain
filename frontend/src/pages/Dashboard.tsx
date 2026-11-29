import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from "recharts";
import { useFetch } from "../api";
import { Alert, Badge, Card, Empty, Loading, PageHeader, StatusBadge, Table, Td, fmtDate } from "../ui";

const COLORS = ["#1d4ed8", "#0891b2", "#059669", "#d97706", "#dc2626", "#7c3aed", "#475569"];
const RESULT_COLOR: Record<string, string> = { VERIFIED: "#059669", INTEGRITY_MISMATCH: "#dc2626", RECORD_INCONSISTENCY: "#b91c1c", VERIFICATION_UNAVAILABLE: "#d97706" };

export default function Dashboard() {
  const { data: d, error, loading } = useFetch<any>("/dashboard");
  if (loading) return <Loading />;
  if (error || !d) return <Alert>{error || "Could not load dashboard"}</Alert>;
  const cards = [
    ["Registered evidence", d.cards.totalEvidence, "text-slate-900"], ["Active investigations", d.cards.activeCases, "text-slate-900"],
    ["Awaiting transfer acceptance", d.cards.awaitingTransferAcceptance, "text-amber-700"], ["Verified evidence", d.cards.verifiedEvidence, "text-emerald-700"],
    ["Integrity mismatches", d.cards.integrityMismatches, d.cards.integrityMismatches ? "text-red-700" : "text-slate-900"],
  ];
  const b = d.blockchain;
  return (
    <>
      <PageHeader title="Dashboard" subtitle="Live figures calculated from the database and the local blockchain node." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {cards.map(([label, value, cls]: any) => (<div key={label} className="rounded-lg border border-slate-200 bg-white p-4"><div className="text-xs text-slate-500">{label}</div><div className={`mt-1 text-3xl font-semibold ${cls}`}>{value}</div></div>))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card title="Blockchain network status">
          {b.connected ? (
            <dl className="space-y-1.5 text-sm">
              <div className="flex justify-between"><dt className="text-slate-500">Connection</dt><dd><Badge tone="green">connected</Badge></dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Chain ID</dt><dd>{b.chainId}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Latest block</dt><dd>{b.blockNumber}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">On-chain events</dt><dd>{b.totalOnChainEvents}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Contract</dt><dd className="font-mono text-xs">{b.contractAddress.slice(0, 10)}...{b.contractAddress.slice(-6)}</dd></div>
            </dl>) : <Alert>Blockchain node unavailable: {b.error}</Alert>}
          <p className="mt-3 text-xs text-slate-500">Local development blockchain for proof-of-concept evaluation. Not a decentralised production network.</p>
        </Card>
        <Card title="Evidence by category">
          {d.charts.evidenceByCategory.length === 0 ? <Empty>No evidence yet.</Empty> : (
            <div className="h-52"><ResponsiveContainer><BarChart data={d.charts.evidenceByCategory}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" tick={{ fontSize: 11 }} /><YAxis allowDecimals={false} width={28} tick={{ fontSize: 11 }} /><Tooltip /><Bar dataKey="value" name="Items" fill="#1d4ed8" radius={[3, 3, 0, 0]} /></BarChart></ResponsiveContainer></div>)}
        </Card>
        <Card title="Verification results">
          {d.charts.verificationsByResult.length === 0 ? <Empty>No verifications run yet.</Empty> : (
            <div className="h-52"><ResponsiveContainer><PieChart><Pie data={d.charts.verificationsByResult} dataKey="value" nameKey="name" innerRadius={40} outerRadius={70}>
              {d.charts.verificationsByResult.map((r: any, i: number) => <Cell key={r.name} fill={RESULT_COLOR[r.name] ?? COLORS[i % COLORS.length]} />)}</Pie><Tooltip /><Legend formatter={(v: string) => v.replace(/_/g, " ").toLowerCase()} wrapperStyle={{ fontSize: 11 }} /></PieChart></ResponsiveContainer></div>)}
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Recent custody transactions">
          {d.recentEvents.length === 0 ? <Empty>No custody events yet.</Empty> : (
            <Table head={["When", "Event", "Evidence", "Actor", "Chain"]}>{d.recentEvents.map((e: any) => (
              <tr key={e.id}><Td className="whitespace-nowrap text-xs">{fmtDate(e.createdAt)}</Td><Td><StatusBadge value={e.type} /></Td>
                <Td><Link className="text-blue-700 hover:underline" to={`/evidence/${e.evidence.id}`}>{e.evidence.evidenceCode}</Link></Td><Td>{e.actor.name}</Td><Td><StatusBadge value={e.blockchainTx?.status} /></Td></tr>))}</Table>)}
        </Card>
        <Card title="Recent system activity">
          {d.recentActivity.length === 0 ? <Empty>No activity yet.</Empty> : (
            <Table head={["When", "Action", "User", "Severity"]}>{d.recentActivity.map((a: any) => (
              <tr key={a.id}><Td className="whitespace-nowrap text-xs">{fmtDate(a.createdAt)}</Td><Td className="text-xs">{a.action}</Td><Td>{a.actor?.name ?? "-"}</Td><Td><StatusBadge value={a.severity} /></Td></tr>))}</Table>)}
        </Card>
      </div>
    </>
  );
}
