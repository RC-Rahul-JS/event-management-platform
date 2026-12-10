import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "./components/Button";
import { Brand, Icon } from "./components/Icon";
import { ErrorMessage, Loading, PageHeading } from "./components/UI";
import { Input, Textarea } from "./components/FormFields";
import { TicketArt } from "./components/TicketArt";
import { api } from "./lib/api";

const logoHelp = "PNG or JPEG, up to 2 MiB and 4 million pixels.";
function logoError(file) {
  return !file ||
    !["image/jpeg", "image/png"].includes(file.type) ||
    file.size > 2 * 1024 * 1024
    ? "Choose a PNG or JPEG logo up to 2 MiB."
    : "";
}
function AccountPanel() {
  return (
    <aside className="hidden flex-col justify-between rounded-l-2xl bg-[#104f4b] p-9 text-white lg:flex">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[.14em] text-teal-100">
        <Icon name="calendar" size={16} />
        Organizer workspace
      </div>
      <div className="py-7">
        <TicketArt />
      </div>
      <div>
        <p className="text-2xl font-semibold tracking-tight">
          A home for your events.
        </p>
        <p className="mt-2 text-sm leading-6 text-teal-100">
          Sign in with your organization account to access your private
          workspace.
        </p>
      </div>
    </aside>
  );
}
export function AccountForm({ register = false }) {
  const navigate = useNavigate(),
    location = useLocation(),
    fileRef = useRef(null),
    errorRef = useRef(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [visible, setVisible] = useState(false);
  const [file, setFile] = useState(null),
    [preview, setPreview] = useState("");
  useEffect(() => {
    if (!file) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);
  function selectLogo(e) {
    const selected = e.target.files[0];
    const problem = selected ? logoError(selected) : "";
    e.target.setCustomValidity(problem);
    setError(problem);
    setFile(problem ? null : selected);
  }
  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget,
      data = new FormData(form);
    const email = data.get("email").trim(),
      password = data.get("password");
    if (register) {
      if (!data.get("name").trim() || !data.get("description").trim()) {
        setError("Enter an organization name and description.");
        return;
      }
      const phone = data.get("phone").trim(),
        digits = phone.replace(/\D/g, "").length;
      if (!/^\+?[0-9() .-]+$/.test(phone) || digits < 7 || digits > 15) {
        setError("Enter a phone number with 7 to 15 digits.");
        form.elements.phone.focus();
        return;
      }
      const problem = logoError(data.get("logo"));
      if (problem) {
        setError(problem);
        return;
      }
    }
    setBusy(true);
    setError("");
    try {
      if (register) {
        await api.post("/auth/register", data);
        navigate("/login", { replace: true, state: { registered: true } });
      } else {
        await api.post("/auth/login", { email, password });
        navigate("/dashboard", { replace: true });
      }
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          "Unable to reach EventFlow. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col justify-center px-4 py-6 sm:px-7">
      <div className={`mx-auto w-full ${register ? "max-w-2xl" : "max-w-4xl"}`}>
        <div className="mb-5 flex items-center justify-between">
          <Brand />
          <span className="flex items-center gap-1.5 text-xs text-muted">
            <Icon name="lock" size={14} />
            Organizer access
          </span>
        </div>
        <div
          className={
            "overflow-hidden rounded-2xl border border-border bg-white shadow-sm " +
            (!register ? "lg:grid lg:grid-cols-[.88fr_1.12fr]" : "")
          }
        >
          {!register && <AccountPanel />}
          <div className="p-5 sm:p-8">
            <PageHeading
              label={register ? "Organization setup" : "Account access"}
              title={register ? "Register your organization" : "Sign in"}
            >
              {register
                ? "Create an organizer account with your contact details and logo."
                : "Enter your email and password to open your dashboard."}
            </PageHeading>
            {!register && location.state?.registered && (
              <p
                role="status"
                className="mb-4 rounded-lg bg-teal-50 p-3 text-sm text-teal-900"
              >
                Organization registered. You can now sign in.
              </p>
            )}
            <form className="grid gap-4" onSubmit={submit}>
              {register && (
                <Input
                  label="Organization name"
                  name="name"
                  autoComplete="organization"
                  required
                  maxLength={120}
                />
              )}
              <div className={register ? "grid gap-4 sm:grid-cols-2" : ""}>
                <Input
                  label="Email"
                  name="email"
                  type="email"
                  required
                  autoComplete={register ? "email" : "username"}
                  maxLength={254}
                  placeholder="you@organization.com"
                />
                {register && (
                  <Input
                    label="Phone"
                    name="phone"
                    type="tel"
                    required
                    autoComplete="tel"
                    maxLength={32}
                  />
                )}
              </div>
              <Input
                label="Password"
                name="password"
                type={visible ? "text" : "password"}
                autoComplete={register ? "new-password" : "current-password"}
                required
                minLength={register ? 10 : 1}
                maxLength={128}
                hint={register ? "Use 10 to 128 characters." : undefined}
                action={
                  <button
                    type="button"
                    aria-label={visible ? "Hide password" : "Show password"}
                    aria-pressed={visible}
                    onClick={() => setVisible((v) => !v)}
                    className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-lg text-muted hover:text-primary"
                  >
                    <Icon name={visible ? "hide" : "eye"} />
                  </button>
                }
              />
              {register && (
                <>
                  <Textarea
                    label="Description"
                    name="description"
                    required
                    maxLength={2000}
                    rows={2}
                    placeholder="Tell us about your organization"
                  />
                  <div>
                    <label
                      htmlFor="org-logo"
                      className="mb-1.5 block text-sm font-medium"
                    >
                      Organization logo
                    </label>
                    <div className="relative flex items-center gap-3 rounded-lg border border-dashed border-slate-400 bg-canvas p-3 focus-within:ring-2 focus-within:ring-primary">
                      {preview ? (
                        <img
                          src={preview}
                          alt="Selected logo preview"
                          className="h-11 w-11 rounded-md border border-border bg-white object-contain"
                        />
                      ) : (
                        <span className="icon-box h-11 w-11">
                          <Icon name="upload" />
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-primary">
                          {file ? file.name : "Choose logo"}
                        </p>
                        <p
                          id="logo-help"
                          className="text-xs leading-5 text-muted"
                        >
                          {logoHelp}
                        </p>
                      </div>
                      <input
                        ref={fileRef}
                        id="org-logo"
                        type="file"
                        name="logo"
                        accept="image/png,image/jpeg"
                        required
                        aria-describedby="logo-help"
                        onChange={selectLogo}
                        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                      />
                    </div>
                  </div>
                </>
              )}
              {error && (
                <div ref={errorRef} tabIndex="-1">
                  <ErrorMessage>{error}</ErrorMessage>
                </div>
              )}
              <Button
                type="submit"
                variant="primary"
                className="min-h-11 w-full"
                disabled={busy}
              >
                {busy ? (
                  <Loading>{register ? "Registering…" : "Signing in…"}</Loading>
                ) : (
                  <>
                    {register ? "Register your organization" : "Sign in"}
                    <Icon name="arrow" size={16} />
                  </>
                )}
              </Button>
            </form>
            <p className="mt-5 border-t border-border pt-4 text-center text-sm text-muted">
              {register ? "Already have an account? " : "New to EventFlow? "}
              <Link
                className="account-link"
                to={register ? "/login" : "/register"}
              >
                {register ? "Sign in" : "Register your organization"}
              </Link>
            </p>
            {!register && (
              <p className="mt-2 text-center text-xs text-muted">
                Platform moderator?{" "}
                <Link className="account-link text-xs" to="/admin/login">
                  Administrator sign in
                </Link>
              </p>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
