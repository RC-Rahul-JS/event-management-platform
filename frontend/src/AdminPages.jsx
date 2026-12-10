import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Button } from "./components/Button";
import { Input } from "./components/FormFields";
import { Icon } from "./components/Icon";
import { Card, EmptyState, ErrorMessage, Loading, PageHeading } from "./components/UI";
import { api } from "./lib/api";

function errorMessage(err, fallback) {
  return err.response?.data?.error?.message || fallback;
}

function AdminConfirmDialog({
  title,
  body,
  confirmLabel,
  busyLabel,
  busy,
  onCancel,
  onConfirm,
}) {
  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === "Escape" && !busy) onCancel();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [busy, onCancel]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-confirm-title"
      onClick={() => {
        if (!busy) onCancel();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl border border-border bg-white p-6 shadow-xl"
      >
        <h2 id="admin-confirm-title" className="text-lg font-semibold text-ink">
          {title}
        </h2>
        <p className="mt-2 text-sm leading-6 text-muted">{body}</p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button disabled={busy} onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="primary" disabled={busy} onClick={onConfirm}>
            {busy ? busyLabel : confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function AdminLogin() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api.post("/admin/login", { email, password });
      navigate("/admin/dashboard", { replace: true });
    } catch (err) {
      setError(errorMessage(err, "Unable to sign in as administrator."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0B172A] px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-700/60 bg-white p-6 shadow-xl sm:p-8">
        <div className="mb-6">
          <p className="eyebrow text-primary">Platform Moderation</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink">
            EventFlow Admin
          </h1>
          <p className="mt-1 text-sm text-muted">
            Sign in with your administrator credentials. Organization accounts cannot access this workspace.
          </p>
        </div>

        <form className="grid gap-4" onSubmit={submit}>
          <Input
            label="Administrator email"
            type="email"
            required
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="admin@eventflow.local"
          />
          <Input
            label="Password"
            type={visible ? "text" : "password"}
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            action={
              <button
                type="button"
                aria-label={visible ? "Hide password" : "Show password"}
                onClick={() => setVisible((v) => !v)}
                className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted hover:text-primary"
              >
                <Icon name={visible ? "hide" : "eye"} />
              </button>
            }
          />
          <ErrorMessage>{error}</ErrorMessage>
          <Button
            type="submit"
            variant="primary"
            className="min-h-11 w-full"
            disabled={busy}
          >
            {busy ? <Loading>Signing in…</Loading> : "Sign in to Admin"}
          </Button>
        </form>

        <p className="mt-5 border-t border-border pt-4 text-center text-xs text-muted">
          Organizer workspace?{" "}
          <Link className="account-link text-xs" to="/login">
            Return to Organizer Login
          </Link>
        </p>
      </div>
    </main>
  );
}

export function AdminWorkspace() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [admin, setAdmin] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api
      .get("/admin/me")
      .then(({ data }) => {
        if (active) setAdmin(data);
      })
      .catch((err) => {
        if (!active) return;
        if (err.response?.status === 401 || err.response?.status === 403) {
          navigate("/admin/login", { replace: true });
        } else {
          setError("Unable to verify administrator session.");
        }
      });
    return () => {
      active = false;
    };
  }, [navigate]);

  async function logout() {
    setBusy(true);
    try {
      await api.post("/admin/logout");
      navigate("/admin/login", { replace: true });
    } catch {
      navigate("/admin/login", { replace: true });
    } finally {
      setBusy(false);
    }
  }

  const navItems = [
    ["/admin/dashboard", "dashboard", "Overview"],
    ["/admin/organizations", "building", "Organizations"],
    ["/admin/events", "calendar", "Events"],
  ];

  const headerTitle = pathname.includes("/organizations")
    ? "Organizations"
    : pathname.includes("/events")
      ? "Events Moderation"
      : "Admin Overview";

  return (
    <div className="min-h-screen bg-canvas lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="flex flex-col bg-[#0B172A] py-6 text-slate-200 lg:sticky lg:top-0 lg:h-screen">
        <div className="px-5 pb-6">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-teal-400">
            Moderation
          </p>
          <p className="mt-1 text-lg font-bold tracking-tight text-white">
            EventFlow Admin
          </p>
        </div>

        <nav aria-label="Admin navigation" className="flex flex-1 flex-wrap gap-1 px-3 lg:flex-col">
          {navItems.map(([to, icon, label]) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors " +
                (isActive
                  ? "bg-teal-600 text-white"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white")
              }
            >
              <Icon name={icon} size={17} />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="mt-4 border-t border-slate-800 px-3 pt-4">
          {admin && (
            <p className="mb-2 truncate px-3 text-xs text-slate-400">
              {admin.email}
            </p>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={logout}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <Icon name="logout" size={16} />
            {busy ? "Signing out…" : "Sign out"}
          </button>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="flex min-h-16 items-center justify-between border-b border-border bg-white px-4 sm:px-7">
          <span className="text-sm font-semibold text-ink">{headerTitle}</span>
          <span className="rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-white">
            Administrator
          </span>
        </header>

        <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-7 lg:px-9 lg:py-8">
          <ErrorMessage>{error}</ErrorMessage>
          {admin ? (
            <Outlet context={admin} />
          ) : (
            <Card className="p-6">
              <Loading>Checking administrator session…</Loading>
            </Card>
          )}
        </main>
      </div>
    </div>
  );
}

export function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .get("/admin/dashboard")
      .then(({ data }) => {
        if (active) setStats(data);
      })
      .catch((err) => {
        if (active) setError(errorMessage(err, "Unable to load platform summary."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <Card className="p-6">
        <Loading>Loading platform statistics…</Loading>
      </Card>
    );
  }

  return (
    <>
      <PageHeading
        label="Platform overview"
        title="Platform Administration"
        action={
          <div className="flex flex-wrap gap-2">
            <Link to="/admin/organizations" className="btn btn-secondary">
              Manage Organizations
            </Link>
            <Link to="/admin/events" className="btn btn-primary">
              Moderate Events
            </Link>
          </div>
        }
      >
        Monitor registered organizations, published events, and total platform registrations.
      </PageHeading>

      <ErrorMessage>{error}</ErrorMessage>

      {stats && (
        <div className="grid gap-4 sm:grid-cols-3">
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              Total organizations
            </p>
            <p className="mt-2 text-3xl font-semibold text-ink">
              {stats.total_organizations}
            </p>
            <p className="mt-1 text-xs text-muted">
              {stats.active_organizations} active accounts
            </p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              Total events
            </p>
            <p className="mt-2 text-3xl font-semibold text-ink">
              {stats.total_events}
            </p>
            <p className="mt-1 text-xs text-muted">
              {stats.published_events} live · {stats.taken_down_events} taken down
            </p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              Total registrations
            </p>
            <p className="mt-2 text-3xl font-semibold text-primary">
              {stats.total_registrations}
            </p>
            <p className="mt-1 text-xs text-muted">
              Across all platform events
            </p>
          </Card>
        </div>
      )}
    </>
  );
}

export function AdminOrganizations() {
  const [orgs, setOrgs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .get("/admin/organizations")
      .then(({ data }) => {
        if (active) setOrgs(data || []);
      })
      .catch((err) => {
        if (active) setError(errorMessage(err, "Unable to load organizations."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function toggleOrganization() {
    if (!pending) return;
    setBusy(true);
    setError("");
    setNotice("");
    const action = pending.is_active ? "deactivate" : "activate";
    try {
      const { data } = await api.post(
        `/admin/organizations/${pending.id}/${action}`,
      );
      setOrgs((prev) => prev.map((item) => (item.id === data.id ? data : item)));
      setNotice(
        data.is_active
          ? `Activated ${data.name}.`
          : `Deactivated ${data.name} and revoked active organizer sessions.`,
      );
      setPending(null);
    } catch (err) {
      setError(errorMessage(err, "Unable to update organization status."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeading label="Organizations" title="Organization Management">
        Activate or deactivate organizer accounts. Deactivated accounts lose private workspace access and public event availability immediately.
      </PageHeading>

      {notice && (
        <p
          role="status"
          className="mb-4 rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-medium text-teal-900"
        >
          {notice}
        </p>
      )}
      <ErrorMessage>{error}</ErrorMessage>

      <Card className="p-5">
        {loading ? (
          <Loading>Loading organizations…</Loading>
        ) : orgs.length === 0 ? (
          <EmptyState
            icon="building"
            title="No organizations registered"
            description="Registered organizations will appear here for platform oversight."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs uppercase tracking-wider text-muted">
                  <th className="py-2.5 pr-3 font-semibold">Organization</th>
                  <th className="px-3 py-2.5 font-semibold">Email</th>
                  <th className="px-3 py-2.5 font-semibold">Status</th>
                  <th className="px-3 py-2.5 font-semibold">Events</th>
                  <th className="py-2.5 pl-3 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {orgs.map((org) => (
                  <tr key={org.id} className="align-middle">
                    <td className="py-3 pr-3 font-semibold text-ink">{org.name}</td>
                    <td className="px-3 py-3 text-muted">{org.email}</td>
                    <td className="px-3 py-3">
                      <span
                        className={
                          "rounded-full px-2.5 py-0.5 text-xs font-semibold " +
                          (org.is_active
                            ? "bg-teal-50 text-primary"
                            : "bg-red-50 text-red-700")
                        }
                      >
                        {org.is_active ? "Active" : "Deactivated"}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-ink">{org.events_count}</td>
                    <td className="py-3 pl-3 text-right">
                      <Button onClick={() => setPending(org)}>
                        {org.is_active ? "Deactivate" : "Activate"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {pending && (
        <AdminConfirmDialog
          title={
            pending.is_active
              ? "Deactivate organization?"
              : "Activate organization?"
          }
          body={
            pending.is_active
              ? `Deactivating ${pending.name} immediately revokes their active sessions, blocks organizer APIs, hides their public event pages, and rejects new registrations while preserving records.`
              : `Activating ${pending.name} restores their ability to sign in and manage events.`
          }
          confirmLabel={pending.is_active ? "Confirm deactivate" : "Confirm activate"}
          busyLabel="Updating…"
          busy={busy}
          onCancel={() => setPending(null)}
          onConfirm={toggleOrganization}
        />
      )}
    </>
  );
}

export function AdminEvents() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .get("/admin/events")
      .then(({ data }) => {
        if (active) setEvents(data || []);
      })
      .catch((err) => {
        if (active) setError(errorMessage(err, "Unable to load events."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function moderateEvent() {
    if (!pending) return;
    setBusy(true);
    setError("");
    setNotice("");
    const action = pending.moderated_by_admin ? "restore" : "takedown";
    try {
      const { data } = await api.post(`/admin/events/${pending.id}/${action}`);
      setEvents((prev) => prev.map((item) => (item.id === data.id ? data : item)));
      setNotice(
        data.moderated_by_admin
          ? `Taken down "${data.name}". Public access and future registrations are blocked.`
          : `Restored "${data.name}" to draft status.`,
      );
      setPending(null);
    } catch (err) {
      setError(errorMessage(err, "Unable to update event moderation status."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeading label="Events" title="Platform Event Moderation">
        Review all platform events and take down inappropriate events while preserving existing participant records.
      </PageHeading>

      {notice && (
        <p
          role="status"
          className="mb-4 rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-medium text-teal-900"
        >
          {notice}
        </p>
      )}
      <ErrorMessage>{error}</ErrorMessage>

      <Card className="p-5">
        {loading ? (
          <Loading>Loading platform events…</Loading>
        ) : events.length === 0 ? (
          <EmptyState
            icon="calendar"
            title="No events created yet"
            description="Events created by organizations will appear here for review."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs uppercase tracking-wider text-muted">
                  <th className="py-2.5 pr-3 font-semibold">Event</th>
                  <th className="px-3 py-2.5 font-semibold">Organization</th>
                  <th className="px-3 py-2.5 font-semibold">Date</th>
                  <th className="px-3 py-2.5 font-semibold">Status</th>
                  <th className="px-3 py-2.5 font-semibold">Registrations</th>
                  <th className="py-2.5 pl-3 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {events.map((ev) => (
                  <tr key={ev.id} className="align-middle">
                    <td className="py-3 pr-3 font-semibold text-ink">{ev.name}</td>
                    <td className="px-3 py-3 text-muted">
                      {ev.organization_name}
                      {!ev.organization_active && " (Deactivated)"}
                    </td>
                    <td className="px-3 py-3 text-muted">{ev.event_date}</td>
                    <td className="px-3 py-3">
                      <span
                        className={
                          "rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize " +
                          (ev.moderated_by_admin
                            ? "bg-red-50 text-red-700"
                            : ev.status === "published"
                              ? "bg-teal-50 text-primary"
                              : "border border-border bg-canvas text-muted")
                        }
                      >
                        {ev.status.replaceAll("_", " ")}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-ink">{ev.registrations_count}</td>
                    <td className="py-3 pl-3 text-right">
                      <Button onClick={() => setPending(ev)}>
                        {ev.moderated_by_admin ? "Restore to Draft" : "Take Down"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {pending && (
        <AdminConfirmDialog
          title={
            pending.moderated_by_admin ? "Restore event to draft?" : "Take down event?"
          }
          body={
            pending.moderated_by_admin
              ? `Restoring ${pending.name} clears the moderation lock and sets its status to draft so the organizer can review it.`
              : `Taking down ${pending.name} removes public access, stops registrations, preserves existing participant records, and prevents the organizer from republishing it.`
          }
          confirmLabel={
            pending.moderated_by_admin ? "Confirm restore" : "Confirm take down"
          }
          busyLabel="Updating…"
          busy={busy}
          onCancel={() => setPending(null)}
          onConfirm={moderateEvent}
        />
      )}
    </>
  );
}
