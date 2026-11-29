import { FormEvent, useState } from "react";
import { Plus } from "lucide-react";
import { api, useFetch } from "../api";
import { Alert, Button, Card, Empty, Field, Input, Loading, Modal, PageHeader, Select, StatusBadge, Table, Td, Textarea, fmtDate } from "../ui";
import { useAuth } from "../auth";

const CATEGORIES = ["Cybercrime", "Fraud", "Data breach", "Identity theft", "Other"];
const blank = { reference: "", title: "", description: "", category: "Cybercrime", agency: "", assigneeIds: [] as string[], status: "OPEN" };

export default function Cases() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useFetch<any[]>("/cases");
  const { data: people } = useFetch<any[]>("/users/directory");
  const [editing, setEditing] = useState<any>(null); // null closed, {} new, {id..} edit
  const [form, setForm] = useState<any>(blank);
  const [err, setErr] = useState("");
  const canWrite = user?.role === "INVESTIGATOR";
  const isOwner = (c: any) => canWrite && (!c.id || c.createdById === user!.id);

  const open = (c?: any) => { setErr(""); setEditing(c ?? {}); setForm(c ? { ...c, assigneeIds: c.assignments.map((a: any) => a.user.id) } : blank); };
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr("");
    try {
      const { reference, title, description, category, agency, assigneeIds, status } = form;
      if (editing.id) await api.patch(`/cases/${editing.id}`, { title, description, category, agency, assigneeIds, status });
      else await api.post("/cases", { reference, title, description, category, agency, assigneeIds });
      setEditing(null); reload();
    } catch (e: any) { setErr(e.message); }
  };
  const toggleAssignee = (id: string) => setForm({ ...form, assigneeIds: form.assigneeIds.includes(id) ? form.assigneeIds.filter((x: string) => x !== id) : [...form.assigneeIds, id] });

  return (
    <>
      <PageHeader title="Case management" subtitle="Investigations and the personnel authorised to work on them." actions={canWrite && <Button onClick={() => open()}><Plus className="h-4 w-4" />New case</Button>} />
      <Card>
        {loading ? <Loading /> : error ? <Alert>{error}</Alert> : !data!.length ? <Empty>No cases yet.{canWrite && " Create the first case to start registering evidence."}</Empty> : (
          <Table head={["Reference", "Title", "Category", "Agency", "Evidence", "Assigned", "Status", "Created", ""]}>{data!.map((c) => (
            <tr key={c.id}><Td className="font-medium">{c.reference}</Td><Td>{c.title}</Td><Td>{c.category}</Td><Td>{c.agency}</Td><Td>{c._count.evidence}</Td>
              <Td className="text-xs">{c.assignments.map((a: any) => a.user.name).join(", ")}</Td><Td><StatusBadge value={c.status} /></Td><Td className="text-xs">{fmtDate(c.createdAt)}</Td>
              <Td><Button variant="secondary" onClick={() => open(c)}>{canWrite && c.createdById === user!.id ? "View / edit" : "View"}</Button></Td></tr>))}</Table>)}
      </Card>
      {editing && (
        <Modal title={editing.id ? `Case ${editing.reference}` : "New case"} onClose={() => setEditing(null)} wide>
          <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
            {err && <div className="sm:col-span-2"><Alert>{err}</Alert></div>}
            <Field label="Case reference" hint="Must be unique."><Input required disabled={!!editing.id} value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} placeholder="NG/CYB/2026/001" /></Field>
            <Field label="Investigation category"><Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</Select></Field>
            <div className="sm:col-span-2"><Field label="Case title"><Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field></div>
            <div className="sm:col-span-2"><Field label="Description"><Textarea required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field></div>
            <Field label="Investigating agency / department"><Input required value={form.agency} onChange={(e) => setForm({ ...form, agency: e.target.value })} /></Field>
            {editing.id && <Field label="Status"><Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}><option value="OPEN">Open</option><option value="CLOSED">Closed</option></Select></Field>}
            <fieldset className="sm:col-span-2"><legend className="mb-1 text-sm font-medium text-slate-700">Authorised personnel</legend>
              <div className="grid gap-1 sm:grid-cols-2">{(people ?? []).filter((p) => p.role !== "ADMIN" && p.id !== user?.id).map((p) => (
                <label key={p.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.assigneeIds.includes(p.id)} onChange={() => toggleAssignee(p.id)} disabled={!isOwner(editing)} />{p.name} <span className="text-xs text-slate-500">({p.role.toLowerCase()})</span></label>))}</div>
              <p className="mt-1 text-xs text-slate-500">You are always assigned to cases you create. Auditors can view all cases.</p></fieldset>
            <div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" variant="secondary" onClick={() => setEditing(null)}>Close</Button>{isOwner(editing) && <Button type="submit">{editing.id ? "Save changes" : "Create case"}</Button>}</div>
          </form>
        </Modal>)}
    </>
  );
}
