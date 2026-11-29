import { FormEvent, useState } from "react";
import { Link2 } from "lucide-react";
import { useAuth } from "../auth";
import { Alert, Button, Field, Input } from "../ui";

export default function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setError("");
    try { await login(email, password); } catch (err: any) { setError(err.message); } finally { setBusy(false); }
  };
  return (
    <div className="flex min-h-screen items-center justify-center bg-navy-900 p-4">
      <div className="w-full max-w-sm rounded-lg bg-white p-6 shadow-xl">
        <div className="mb-5 flex items-center gap-2"><Link2 className="h-6 w-6 text-blue-700" /><div><div className="font-semibold text-slate-900">FORENSIC-CHAIN NG</div><div className="text-xs text-slate-500">Digital evidence chain-of-custody</div></div></div>
        <form onSubmit={submit} className="space-y-4">
          {error && <Alert>{error}</Alert>}
          <Field label="Email"><Input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label="Password"><Input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          <Button type="submit" loading={busy} className="w-full">Sign in</Button>
        </form>
        <p className="mt-4 text-xs text-slate-500">Academic proof-of-concept. Use only synthetic demonstration evidence.</p>
      </div>
    </div>
  );
}
