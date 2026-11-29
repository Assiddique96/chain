import { Alert, Loading, Modal, Mono } from "../ui";
import { useFetch } from "../api";

/** Shows the transaction exactly as the blockchain node reports it (not from the application database). */
export default function TxInspector({ hash, onClose }: { hash: string; onClose: () => void }) {
  const { data, error, loading } = useFetch<any>(`/blockchain/tx/${hash}`);
  return (
    <Modal title="Blockchain transaction" onClose={onClose} wide>
      {loading ? <Loading /> : error ? <Alert>{error}</Alert> : (
        <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-[170px_1fr]">
          {[["Transaction hash", data.hash], ["Status", data.status], ["Block number", data.blockNumber], ["Block hash", data.blockHash],
            ["Block time", data.timestamp ? new Date(data.timestamp * 1000).toLocaleString() : "-"], ["From (gateway)", data.from], ["Contract", data.to], ["Gas used", data.gasUsed], ["Function called", data.function]]
            .map(([k, v]) => (<><dt className="text-slate-500">{k}</dt><dd><Mono>{String(v)}</Mono></dd></>))}
          <dt className="text-slate-500">Arguments</dt>
          <dd className="space-y-1">{data.arguments.map((a: any) => <div key={a.name}><span className="text-slate-500">{a.name}: </span><Mono>{a.value}</Mono></div>)}</dd>
        </dl>)}
      <p className="mt-4 text-xs text-slate-500">Local development blockchain (proof of concept). A record here proves the entry exists on this chain; it does not by itself establish legal admissibility.</p>
    </Modal>
  );
}
