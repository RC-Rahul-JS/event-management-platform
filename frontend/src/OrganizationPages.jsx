import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "./components/Button";
import { api } from "./lib/api";

function errorMessage(err) {
  return err.response?.data?.error?.message || "Unable to reach EventFlow. Please try again.";
}

function Field({ label, children }) {
  return <label className="grid gap-1 text-sm font-semibold">{label}{children}</label>;
}

const inputClass = "w-full rounded-lg border border-border bg-white px-3 py-2 text-base font-normal";

export function AccountForm({ register = false }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const title = register ? "Register your organization" : "Sign in";
  async function submit(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = data.get("email").trim();
    const password = data.get("password");
    if (register) {
      const phone = data.get("phone").trim();
      const digits = phone.replace(/\D/g, "").length;
      const logo = data.get("logo");
      if (!data.get("name").trim() || !data.get("description").trim()) {
        setError("Enter an organization name and description."); return;
      }
      if (!/^\+?[0-9() .-]+$/.test(phone) || digits < 7 || digits > 15) {
        setError("Enter a phone number with 7 to 15 digits."); return;
      }
      if (!["image/jpeg", "image/png"].includes(logo.type) || logo.size > 2 * 1024 * 1024) {
        setError("Choose a PNG or JPEG logo up to 2 MiB."); return;
      }
    }
    setError(""); setBusy(true);
    try {
      if (register) {
        await api.post("/auth/register", data);
        navigate("/login", { replace: true, state: { registered: true } });
      } else {
        await api.post("/auth/login", { email, password });
        navigate("/dashboard", { replace: true });
      }
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  }
  return <section className="panel mx-auto max-w-xl">
    <p className="eyebrow text-primary">Organizer access</p>
    <h1 className="my-3 text-3xl font-semibold">{title}</h1>
    {!register && location.state?.registered && <p role="status">Organization registered. Sign in to open your dashboard.</p>}
    <form className="my-6 grid gap-4" onSubmit={submit}>
      {register && <Field label="Organization name"><input name="name" autoComplete="organization" required maxLength={120} className={inputClass}/></Field>}
      <Field label="Email"><input name="email" type="email" required autoComplete="email" maxLength={254} className={inputClass}/></Field>
      <Field label="Password"><input name="password" type="password" autoComplete={register ? "new-password" : "current-password"} required minLength={register ? 10 : 1} maxLength={128} className={inputClass}/></Field>
      {register && <>
        <p className="text-sm text-muted">Use 10 to 128 characters for your password.</p>
        <Field label="Phone"><input name="phone" type="tel" autoComplete="tel" required maxLength={32} className={inputClass}/></Field>
        <Field label="Description"><textarea name="description" required maxLength={2000} rows={3} className={inputClass}/></Field>
        <Field label="Organization logo (PNG or JPEG, up to 2 MiB)"><input name="logo" type="file" required accept="image/png,image/jpeg" className={inputClass}/></Field>
      </>}
      {error && <p role="alert" className="text-red-800">{error}</p>}
      <button className="rounded-lg bg-primary px-4 py-3 font-semibold text-white disabled:opacity-60" disabled={busy}>{busy ? "Please wait…" : title}</button>
    </form>
    <Link className="font-semibold text-primary underline" to={register ? "/login" : "/register"}>{register ? "Already registered? Sign in" : "Create an organization account"}</Link>
  </section>;
}

export function Dashboard() {
  const navigate = useNavigate();
  const [org, setOrg] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    api.get("/auth/me").then(({data}) => { if (active) setOrg(data); })
      .catch(err => {
        if (!active) return;
        if (err.response?.status === 401) navigate("/login", { replace: true });
        else setError(errorMessage(err));
      });
    return () => { active = false; };
  }, [navigate, attempt]);
  async function logout() {
    setBusy(true); setError("");
    try { await api.post("/auth/logout"); navigate("/login", { replace: true }); }
    catch (err) {
      if (err.response?.status === 401) navigate("/login", { replace: true });
      else setError(errorMessage(err));
    } finally { setBusy(false); }
  }
  return <section className="panel">
    <p className="eyebrow text-primary">Private workspace</p>
    <h1 className="my-3 text-3xl font-semibold">Organization dashboard</h1>
    {error && <p role="alert" className="my-4 text-red-800">{error}</p>}
    {!org && (error ? <Button onClick={() => {setError(""); setAttempt(attempt + 1);}}>Retry</Button> : <p role="status">Checking your session…</p>)}
    {org && <>
      <img src={`/api/organizations/${org.id}/logo`} alt={org.name + " logo"} className="mt-6 h-20 w-20 rounded-xl border border-border object-contain"/>
      <h2 className="mt-3 break-words text-2xl font-semibold">{org.name}</h2>
      <p className="my-3 whitespace-pre-line break-words">{org.description}</p>
      <p className="mb-6 break-words text-muted">{org.email} · {org.phone}</p>
      <Button disabled={busy} onClick={logout}>{busy ? "Signing out…" : "Sign out"}</Button>
    </>}
  </section>;
}
