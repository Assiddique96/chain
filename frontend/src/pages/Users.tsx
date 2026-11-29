import { FormEvent, useState } from "react";
import { UserPlus } from "lucide-react";
import { api, useFetch } from "../api";
import { Alert, Button, Card, Confirm, Field, Input, Loading, Modal, PageHeader, Select, StatusBadge, Table, Td, fmtDate } from "../ui";
import { ROLE_LABEL, Role, useAuth } from "../auth";

export default function Users() {
  const { user: me } = useAuth();
  const { data, loading, error, reload } = useFetch<any[]>("/users");
  const [create, setCreate] = useState(false);
  const [toggle, setToggle] = useState<any>(null);
  const [msg, setMsg] = useState("");
  const [form, setForm] = useState({ name: "", email: "", role: "INVESTIGATOR", department: "", password: "" });
  const [formErr, setFormErr] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setFormErr("");
    try { await api.post("/users", form); setCreate(false); setForm({ name: "", email: "", role: "INVESTIGATOR", department: "", password: "" }); setMsg("User created."); reload(); }
    catch (err: any) { setFormErr(err.message); }
  };
  const patch = async (id: string, body: any) => { try { await api.patch(`/users/${id}`, body); setMsg("User updated."); reload(); } catch (e: any) { setMsg(e.message); } };

  return (
    <>
      <PageHeader title="User management" subtitle="Create accounts, assign roles and enable or disable access." actions={<Button onClick={() => setCreate(true)}><UserPlus className="h-4 w-4" />New user</Button>} />
      {msg && <div className="mb-3"><Alert tone="blue">{msg}</Alert></div>}
      <Card>
        {loading ? <Loading /> : error ? <Alert>{error}</Alert> : (
          <Table head={["Name", "Email", "Role", "Status", "Last login", "Blockchain address", ""]}>{data!.map((u) => (
            <tr key={u.id}><Td>{u.name}<div className="text-xs text-slate-500">{u.department}</div></Td><Td>{u.email}</Td>
              <Td><Select aria-label={`Role for ${u.name}`} value={u.role} disabled={u.id === me?.id} onChange={(e) => patch(u.id, { role: e.target.value })} className="!w-48">
                {(Object.keys(ROLE_LABEL) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</Select></Td>
              <Td><StatusBadge value={u.status} /></Td><Td className="text-xs">{fmtDate(u.lastLoginAt)}</Td>
              <Td className="font-mono text-xs">{u.walletAddress.slice(0, 8)}...{u.walletAddress.slice(-4)}</Td>
              <Td>{u.id !== me?.id && <Button variant="secondary" onClick={() => setToggle(u)}>{u.status === "ACTIVE" ? "Disable" : "Enable"}</Button>}</Td></tr>))}</Table>)}
      </Card>
      {create && (
        <Modal title="Create user" onClose={() => setCreate(false)}>
          <form onSubmit={submit} className="space-y-3">
            {formErr && <Alert>{formErr}</Alert>}
            <Field label="Full name"><Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label="Email"><Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
            <Field label="Role"><Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>{(Object.keys(ROLE_LABEL) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</Select></Field>
            <Field label="Department"><Input value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} /></Field>
            <Field label="Initial password" hint="At least 10 characters with upper case, lower case and a digit."><Input type="password" required autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
            <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={() => setCreate(false)}>Cancel</Button><Button type="submit">Create user</Button></div>
          </form>
        </Modal>)}
      {toggle && <Confirm title={`${toggle.status === "ACTIVE" ? "Disable" : "Enable"} account`} danger={toggle.status === "ACTIVE"} confirmLabel={toggle.status === "ACTIVE" ? "Disable account" : "Enable account"}
        message={<>{toggle.status === "ACTIVE" ? `${toggle.name} will be signed out and unable to log in.` : `${toggle.name} will be able to log in again.`}</>}
        onConfirm={() => patch(toggle.id, { status: toggle.status === "ACTIVE" ? "DISABLED" : "ACTIVE" })} onClose={() => setToggle(null)} />}
    </>
  );
}
