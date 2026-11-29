import { ReactNode, ButtonHTMLAttributes, useState } from "react";
import { X, Loader2, ExternalLink } from "lucide-react";

export const fmtDate = (d?: string | Date | null) => (d ? new Date(d).toLocaleString() : "-");
export const shortHash = (h?: string | null, n = 10) => (h ? `${h.slice(0, n)}...${h.slice(-6)}` : "-");

export function Button({ variant = "primary", loading, className = "", children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "danger"; loading?: boolean }) {
  const v = { primary: "bg-blue-700 text-white hover:bg-blue-800", secondary: "bg-white text-slate-700 border border-slate-300 hover:bg-slate-50", danger: "bg-red-700 text-white hover:bg-red-800" }[variant];
  return (
    <button {...p} disabled={p.disabled || loading} className={`inline-flex items-center justify-center gap-2 rounded-md px-3.5 py-2 text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed ${v} ${className}`}>
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}{children}
    </button>
  );
}

export const Card = ({ title, actions, children, className = "" }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={`rounded-lg border border-slate-200 bg-white ${className}`}>
    {(title || actions) && <header className="flex items-center justify-between border-b border-slate-100 px-4 py-3"><h2 className="text-sm font-semibold text-slate-800">{title}</h2>{actions}</header>}
    <div className="p-4">{children}</div>
  </section>
);

export const PageHeader = ({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) => (
  <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
    <div><h1 className="text-xl font-semibold text-slate-900">{title}</h1>{subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}</div>{actions}
  </div>
);

const TONES: Record<string, string> = {
  green: "bg-emerald-50 text-emerald-700 ring-emerald-200", red: "bg-red-50 text-red-700 ring-red-200", amber: "bg-amber-50 text-amber-700 ring-amber-200",
  blue: "bg-blue-50 text-blue-700 ring-blue-200", gray: "bg-slate-100 text-slate-600 ring-slate-200",
};
export const Badge = ({ tone = "gray", children }: { tone?: keyof typeof TONES | string; children: ReactNode }) => (
  <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${TONES[tone] ?? TONES.gray}`}>{children}</span>
);

const STATUS_TONE: Record<string, string> = {
  VERIFIED: "green", CONFIRMED: "green", ON_CHAIN_MATCH: "green", ACCEPTED: "green", ACTIVE: "green", OPEN: "green", REGISTERED: "blue", UNDER_EXAMINATION: "blue", INFO: "gray",
  INTEGRITY_MISMATCH: "red", RECORD_INCONSISTENCY: "red", FLAGGED: "red", FAILED: "red", ON_CHAIN_MISMATCH: "red", REJECTED: "red", CRITICAL: "red", DISABLED: "red",
  PENDING: "amber", IN_TRANSIT: "amber", VERIFICATION_UNAVAILABLE: "amber", CHAIN_UNAVAILABLE: "amber", WARNING: "amber", CLOSED: "gray",
};
export const StatusBadge = ({ value }: { value?: string | null }) => (value ? <Badge tone={STATUS_TONE[value] ?? "gray"}>{value.replace(/_/g, " ").toLowerCase()}</Badge> : <>-</>);

export const Field = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) => (
  <label className="block text-sm"><span className="mb-1 block font-medium text-slate-700">{label}</span>{children}{hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}</label>
);
const inputCls = "w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm placeholder:text-slate-400 focus:border-blue-600";
export const Input = (p: React.InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={`${inputCls} ${p.className ?? ""}`} />;
export const Select = (p: React.SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={`${inputCls} ${p.className ?? ""}`} />;
export const Textarea = (p: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea rows={3} {...p} className={`${inputCls} ${p.className ?? ""}`} />;

export const Alert = ({ tone = "red", children }: { tone?: "red" | "green" | "amber" | "blue"; children: ReactNode }) => (
  <div role="alert" className={`rounded-md border px-3 py-2 text-sm ${{ red: "border-red-200 bg-red-50 text-red-800", green: "border-emerald-200 bg-emerald-50 text-emerald-800", amber: "border-amber-200 bg-amber-50 text-amber-800", blue: "border-blue-200 bg-blue-50 text-blue-800" }[tone]}`}>{children}</div>
);

export const Empty = ({ children }: { children: ReactNode }) => <div className="px-4 py-10 text-center text-sm text-slate-500">{children}</div>;
export const Loading = () => <div className="flex items-center gap-2 py-10 justify-center text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading...</div>;

export const Table = ({ head, children }: { head: string[]; children: ReactNode }) => (
  <div className="overflow-x-auto"><table className="w-full text-left text-sm">
    <thead><tr className="border-b border-slate-200 text-xs text-slate-500">{head.map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
    <tbody className="divide-y divide-slate-100">{children}</tbody></table></div>
);
export const Td = ({ children, className = "" }: { children: ReactNode; className?: string }) => <td className={`px-3 py-2.5 align-top ${className}`}>{children}</td>;
export const Mono = ({ children }: { children: ReactNode }) => <span className="font-mono text-xs break-all">{children}</span>;

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className={`max-h-[90vh] w-full overflow-y-auto rounded-lg bg-white shadow-xl ${wide ? "max-w-3xl" : "max-w-lg"}`}>
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3"><h3 className="font-semibold">{title}</h3>
          <button onClick={onClose} aria-label="Close" className="rounded p-1 text-slate-500 hover:bg-slate-100"><X className="h-4 w-4" /></button></div>
        <div className="p-4">{children}</div>
      </div>
    </div>
  );
}

/** Confirmation dialog for sensitive operations. */
export function Confirm({ title, message, confirmLabel, danger, onConfirm, onClose }: { title: string; message: ReactNode; confirmLabel: string; danger?: boolean; onConfirm: () => Promise<void> | void; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal title={title} onClose={onClose}>
      <div className="text-sm text-slate-600">{message}</div>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button variant={danger ? "danger" : "primary"} loading={busy} onClick={async () => { setBusy(true); try { await onConfirm(); } finally { setBusy(false); onClose(); } }}>{confirmLabel}</Button>
      </div>
    </Modal>
  );
}

export const TxLink = ({ hash, onInspect }: { hash?: string | null; onInspect?: (h: string) => void }) =>
  hash ? <button type="button" onClick={() => onInspect?.(hash)} className="inline-flex items-center gap-1 font-mono text-xs text-blue-700 hover:underline" title={hash}>{shortHash(hash, 8)}<ExternalLink className="h-3 w-3" /></button> : <span className="text-slate-400">-</span>;
