import { useEffect, useRef, useState } from "react";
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

function OrgAvatar({ org, size = "h-9 w-9" }) {
  if (org.has_logo) {
    return (
      <img
        src={`/api/admin/organizations/${org.id}/logo`}
        alt={`${org.name} logo`}
        className={`${size} shrink-0 rounded-lg border border-border bg-white object-contain`}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`${size} grid shrink-0 place-items-center rounded-lg border border-border bg-teal-50 text-xs font-bold uppercase text-primary`}
    >
      {(org.name || "O").slice(0, 2)}
    </span>
  );
}

function EventThumb({ ev }) {
  const src = ev.has_banner
    ? `/api/admin/events/${ev.id}/media/banner`
    : ev.has_logo
      ? `/api/admin/events/${ev.id}/media/logo`
      : "";
  if (src) {
    return (
      <img
        src={src}
        alt={`${ev.name} thumbnail`}
        className="h-10 w-14 shrink-0 rounded-md border border-border bg-canvas object-cover"
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className="grid h-10 w-14 shrink-0 place-items-center rounded-md border border-border bg-teal-50 text-primary"
    >
      <Icon name="calendar" size={16} />
    </span>
  );
}

function OrgStatusDonut({ activeCount, inactiveCount }) {
  const total = activeCount + inactiveCount;
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const activeRatio = total > 0 ? activeCount / total : 0;
  const activeStroke = activeRatio * circumference;

  return (
    <div className="flex flex-wrap items-center gap-6">
      <svg
        role="img"
        aria-label="Organization status breakdown"
        viewBox="0 0 100 100"
        className="h-28 w-28 shrink-0"
      >
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke={total === 0 ? "#E2E8F0" : "#FECACA"}
          strokeWidth="14"
        />
        {total > 0 && activeCount > 0 && (
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            stroke="#0D9488"
            strokeWidth="14"
            strokeDasharray={`${activeStroke} ${circumference}`}
            transform="rotate(-90 50 50)"
          />
        )}
        <text
          x="50"
          y="48"
          textAnchor="middle"
          fontSize="16"
          fontWeight="700"
          fill="#0F172A"
        >
          {total}
        </text>
        <text
          x="50"
          y="62"
          textAnchor="middle"
          fontSize="8.5"
          fontWeight="600"
          fill="#64748B"
        >
          TOTAL
        </text>
      </svg>

      <div className="flex-1 space-y-2.5 text-sm">
        <div className="flex items-center justify-between gap-4 rounded-lg border border-border bg-canvas px-3 py-2">
          <span className="flex items-center gap-2 font-medium text-ink">
            <span className="h-2.5 w-2.5 rounded-full bg-teal-600" />
            Active organizations
          </span>
          <span className="font-semibold text-ink">{activeCount}</span>
        </div>
        <div className="flex items-center justify-between gap-4 rounded-lg border border-border bg-canvas px-3 py-2">
          <span className="flex items-center gap-2 font-medium text-ink">
            <span className="h-2.5 w-2.5 rounded-full bg-red-300" />
            Inactive organizations
          </span>
          <span className="font-semibold text-ink">{inactiveCount}</span>
        </div>
      </div>
    </div>
  );
}

function EventStatusBars({ stats }) {
  const rows = [
    { label: "Published", count: stats.published_events || 0, color: "bg-teal-600" },
    { label: "Draft", count: stats.draft_events || 0, color: "bg-slate-400" },
    { label: "Closed", count: stats.closed_events || 0, color: "bg-amber-500" },
    { label: "Cancelled", count: stats.cancelled_events || 0, color: "bg-slate-600" },
    { label: "Taken down", count: stats.taken_down_events || 0, color: "bg-red-600" },
  ];
  const maxVal = Math.max(1, ...rows.map((r) => r.count));

  return (
    <div role="img" aria-label="Event status breakdown" className="space-y-3">
      {rows.map((row) => {
        const widthPct = Math.round((row.count / maxVal) * 100);
        return (
          <div key={row.label} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-ink">{row.label}</span>
              <span className="font-semibold text-muted">{row.count}</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full ${row.color}`}
                style={{ width: `${row.count > 0 ? Math.max(4, widthPct) : 0}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function AdminOrgDetailModal({ orgDetail, loading, error, onClose }) {
  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-org-detail-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-border bg-white p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
          <div>
            <p className="eyebrow text-primary">Organization Profile</p>
            <h2
              id="admin-org-detail-title"
              className="mt-0.5 text-lg font-semibold text-ink"
            >
              {orgDetail?.name || "Organization details"}
            </h2>
          </div>
          <Button onClick={onClose} aria-label="Close organization details">
            Close
          </Button>
        </div>

        {loading ? (
          <div className="py-6">
            <Loading>Loading organization details…</Loading>
          </div>
        ) : error ? (
          <div className="py-4">
            <ErrorMessage>{error}</ErrorMessage>
          </div>
        ) : orgDetail ? (
          <div className="mt-4 space-y-5 text-sm">
            <div className="flex flex-wrap items-center gap-4 rounded-xl border border-border bg-canvas p-4">
              <OrgAvatar org={orgDetail} size="h-12 w-12" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-ink">{orgDetail.name}</p>
                <p className="text-xs text-muted">
                  {orgDetail.email} · {orgDetail.phone}
                </p>
              </div>
              <span
                className={
                  "rounded-full px-2.5 py-0.5 text-xs font-semibold " +
                  (orgDetail.is_active
                    ? "bg-teal-50 text-primary"
                    : "bg-red-50 text-red-700")
                }
              >
                {orgDetail.is_active ? "Active" : "Deactivated"}
              </span>
            </div>

            {orgDetail.description && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Description
                </p>
                <p className="mt-1 whitespace-pre-line text-sm leading-6 text-ink">
                  {orgDetail.description}
                </p>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-border bg-canvas p-3">
                <p className="text-xs text-muted">Total events</p>
                <p className="mt-1 text-lg font-semibold text-ink">
                  {orgDetail.events_count}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-canvas p-3">
                <p className="text-xs text-muted">Published events</p>
                <p className="mt-1 text-lg font-semibold text-ink">
                  {orgDetail.published_events_count}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-canvas p-3">
                <p className="text-xs text-muted">Total registrations</p>
                <p className="mt-1 text-lg font-semibold text-primary">
                  {orgDetail.registrations_count}
                </p>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">
                Event summaries ({orgDetail.events.length})
              </p>
              {orgDetail.events.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border p-4 text-xs text-muted">
                  This organization has not created any events yet.
                </p>
              ) : (
                <div className="divide-y divide-border rounded-xl border border-border">
                  {orgDetail.events.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-ink">{ev.name}</p>
                        <p className="text-xs text-muted">
                          {ev.category} · {ev.event_date} · {ev.registrations_count} registered
                        </p>
                      </div>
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
                        {ev.moderated_by_admin ? "taken down" : ev.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function AdminEventDetailModal({ detail, loading, error, onClose }) {
  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-event-detail-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-border bg-white p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
          <div>
            <p className="eyebrow text-primary">Event Moderation Review</p>
            <h2
              id="admin-event-detail-title"
              className="mt-0.5 text-lg font-semibold text-ink"
            >
              {detail?.name || "Event details"}
            </h2>
          </div>
          <Button onClick={onClose} aria-label="Close event details">
            Close
          </Button>
        </div>

        {loading ? (
          <div className="py-6">
            <Loading>Loading event summary…</Loading>
          </div>
        ) : error ? (
          <div className="py-4">
            <ErrorMessage>{error}</ErrorMessage>
          </div>
        ) : detail ? (
          <div className="mt-4 space-y-5 text-sm">
            {detail.has_banner && (
              <img
                src={`/api/admin/events/${detail.id}/media/banner`}
                alt={`${detail.name} banner`}
                className="h-44 w-full rounded-xl border border-border object-cover"
              />
            )}

            <dl className="grid gap-3 rounded-xl border border-border bg-canvas p-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted">Organization</dt>
                <dd className="font-semibold text-ink">
                  {detail.organization_name}
                  {!detail.organization_active && " (Deactivated)"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Status</dt>
                <dd className="font-semibold capitalize text-ink">
                  {detail.status.replaceAll("_", " ")} ·{" "}
                  {detail.moderated_by_admin ? "Moderated (Taken down)" : "Active"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Schedule</dt>
                <dd className="font-medium text-ink">
                  {detail.event_date}{" "}
                  {detail.start_time && detail.end_time
                    ? `(${detail.start_time}–${detail.end_time})`
                    : ""}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Venue / format</dt>
                <dd className="truncate font-medium text-ink">
                  {detail.event_type === "online"
                    ? detail.online_event_url || "Online"
                    : detail.venue || "Offline"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Organizer contact</dt>
                <dd className="text-xs font-medium text-ink">
                  {detail.organizer_name} · {detail.contact_email}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Registrations / Cap</dt>
                <dd className="font-semibold text-primary">
                  {detail.registrations_count}
                  {detail.max_registrations != null
                    ? ` / ${detail.max_registrations}`
                    : ""}
                </dd>
              </div>
            </dl>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                Description
              </p>
              <p className="mt-1 whitespace-pre-line text-sm leading-6 text-ink">
                {detail.description}
              </p>
            </div>

            {detail.categories?.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">
                  Ticket Categories ({detail.categories.length})
                </p>
                <div className="divide-y divide-border rounded-xl border border-border">
                  {detail.categories.map((cat) => (
                    <div
                      key={cat.id}
                      className="flex items-center justify-between px-4 py-2 text-xs"
                    >
                      <span className="font-semibold text-ink">{cat.name}</span>
                      <span className="text-muted">
                        {cat.registered_count} / {cat.capacity} claimed
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {detail.public_available && (
              <div className="flex justify-end border-t border-border pt-4">
                <Link
                  to={detail.public_path}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-secondary"
                >
                  <Icon name="globe" size={15} />
                  Open Public Event
                </Link>
              </div>
            )}
          </div>
        ) : null}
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
            Back to Organization Login
          </Link>
        </p>
      </div>
    </main>
  );
}

function AdminNavContent({ navItems, admin, busy, onLogout, onNavigate }) {
  return (
    <div className="flex h-full flex-col overflow-y-auto py-6">
      <div className="px-5 pb-6">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-teal-400">
          Moderation
        </p>
        <p className="mt-1 text-lg font-bold tracking-tight text-white">
          EventFlow Admin
        </p>
      </div>

      <nav aria-label="Admin navigation" className="flex flex-1 flex-col gap-1 px-3">
        {navItems.map(([to, icon, label]) => (
          <NavLink
            key={to}
            to={to}
            end
            onClick={onNavigate}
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
          onClick={onLogout}
          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
        >
          <Icon name="logout" size={16} />
          {busy ? "Signing out…" : "Sign out"}
        </button>
      </div>
    </div>
  );
}

export function AdminWorkspace() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const drawerRef = useRef(null);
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
    <div className="min-h-screen bg-canvas lg:grid lg:grid-cols-[250px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-screen flex-col bg-[#0B172A] text-slate-200 lg:flex">
        <AdminNavContent
          navItems={navItems}
          admin={admin}
          busy={busy}
          onLogout={logout}
        />
      </aside>

      <dialog
        ref={drawerRef}
        aria-label="Admin navigation drawer"
        className="drawer bg-[#0B172A] text-slate-200"
        onClick={(e) => {
          if (e.target === drawerRef.current) drawerRef.current.close();
        }}
      >
        <div className="relative h-full bg-[#0B172A]">
          <button
            type="button"
            aria-label="Close admin navigation"
            className="absolute right-3 top-5 p-2 text-slate-300 hover:text-white"
            onClick={() => drawerRef.current.close()}
          >
            <Icon name="close" />
          </button>
          <AdminNavContent
            navItems={navItems}
            admin={admin}
            busy={busy}
            onLogout={logout}
            onNavigate={() => drawerRef.current?.close()}
          />
        </div>
      </dialog>

      <div className="min-w-0">
        <header className="flex min-h-16 items-center justify-between gap-3 border-b border-border bg-white px-4 sm:px-7">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Open admin navigation"
              aria-haspopup="dialog"
              className="btn btn-secondary px-2 lg:hidden"
              onClick={() => drawerRef.current?.showModal()}
            >
              <Icon name="menu" />
            </button>
            <span className="text-sm font-semibold text-ink">{headerTitle}</span>
          </div>
          <span className="rounded-full bg-[#0B172A] px-3 py-1 text-xs font-semibold text-white">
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
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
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
  }, [attempt]);

  if (loading) {
    return (
      <Card className="p-6">
        <Loading>Loading platform statistics…</Loading>
      </Card>
    );
  }

  const inactiveOrgs =
    stats?.inactive_organizations ??
    Math.max(0, (stats?.total_organizations || 0) - (stats?.active_organizations || 0));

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
        Monitor registered organizations, published events, moderation actions, and total participant registrations.
      </PageHeading>

      {error && (
        <div className="mb-4">
          <ErrorMessage>{error}</ErrorMessage>
          <Button onClick={() => setAttempt((a) => a + 1)}>Retry</Button>
        </div>
      )}

      {stats && (
        <div className="space-y-6">
          {/* Summary Statistics Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Card className="p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                Total organizations
              </p>
              <p className="mt-2 text-3xl font-semibold text-ink">
                {stats.total_organizations}
              </p>
              <p className="mt-1 text-xs text-muted">
                {stats.active_organizations} active · {inactiveOrgs} inactive
              </p>
            </Card>
            <Card className="p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                Active organizations
              </p>
              <p className="mt-2 text-3xl font-semibold text-primary">
                {stats.active_organizations}
              </p>
              <p className="mt-1 text-xs text-muted">Authorized workspace access</p>
            </Card>
            <Card className="p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                Total events
              </p>
              <p className="mt-2 text-3xl font-semibold text-ink">
                {stats.total_events}
              </p>
              <p className="mt-1 text-xs text-muted">
                {stats.published_events} published
              </p>
            </Card>
            <Card className="p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                Taken-down events
              </p>
              <p className="mt-2 text-3xl font-semibold text-red-600">
                {stats.taken_down_events}
              </p>
              <p className="mt-1 text-xs text-muted">Blocked by moderation</p>
            </Card>
            <Card className="p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                Total registrations
              </p>
              <p className="mt-2 text-3xl font-semibold text-primary">
                {stats.total_registrations}
              </p>
              <p className="mt-1 text-xs text-muted">Across all platform events</p>
            </Card>
          </div>

          {/* Real Visualizations */}
          <div className="grid gap-5 lg:grid-cols-2">
            <Card className="p-5">
              <div className="mb-4 flex items-center justify-between gap-2 border-b border-border pb-3">
                <div>
                  <h2 className="text-base font-semibold text-ink">
                    Organization Status Breakdown
                  </h2>
                  <p className="text-xs text-muted">
                    Active vs. deactivated organizer accounts
                  </p>
                </div>
                <Link to="/admin/organizations" className="account-link text-xs">
                  View all →
                </Link>
              </div>
              <OrgStatusDonut
                activeCount={stats.active_organizations || 0}
                inactiveCount={inactiveOrgs}
              />
            </Card>

            <Card className="p-5">
              <div className="mb-4 flex items-center justify-between gap-2 border-b border-border pb-3">
                <div>
                  <h2 className="text-base font-semibold text-ink">
                    Event Status Breakdown
                  </h2>
                  <p className="text-xs text-muted">
                    Distribution across publication and moderation states
                  </p>
                </div>
                <Link to="/admin/events" className="account-link text-xs">
                  View all →
                </Link>
              </div>
              <EventStatusBars stats={stats} />
            </Card>
          </div>

          {/* Recent Organizations & Recent Events */}
          <div className="grid gap-5 lg:grid-cols-2">
            <Card className="p-5">
              <div className="mb-4 flex items-center justify-between gap-2 border-b border-border pb-3">
                <div>
                  <h2 className="text-base font-semibold text-ink">
                    Recent Organizations
                  </h2>
                  <p className="text-xs text-muted">Latest registered organizer accounts</p>
                </div>
                <Link to="/admin/organizations" className="btn btn-secondary min-h-9 px-3 text-xs">
                  Manage
                </Link>
              </div>
              {!(stats.recent_organizations || []).length ? (
                <EmptyState
                  icon="building"
                  title="No organizations yet"
                  description="New organizer registrations will appear here."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-border text-[11px] uppercase tracking-wider text-muted">
                        <th className="py-2 pr-2 font-semibold">Organization</th>
                        <th className="px-2 py-2 font-semibold">Status</th>
                        <th className="py-2 pl-2 text-right font-semibold">Events</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {stats.recent_organizations.map((org) => (
                        <tr key={org.id}>
                          <td className="py-2.5 pr-2">
                            <div className="flex items-center gap-2.5">
                              <OrgAvatar org={org} size="h-8 w-8" />
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-ink">
                                  {org.name}
                                </p>
                                <p className="truncate text-xs text-muted">
                                  {org.email}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-2 py-2.5">
                            <span
                              className={
                                "rounded-full px-2 py-0.5 text-[11px] font-semibold " +
                                (org.is_active
                                  ? "bg-teal-50 text-primary"
                                  : "bg-red-50 text-red-700")
                              }
                            >
                              {org.is_active ? "Active" : "Inactive"}
                            </span>
                          </td>
                          <td className="py-2.5 pl-2 text-right font-medium text-ink">
                            {org.events_count}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            <Card className="p-5">
              <div className="mb-4 flex items-center justify-between gap-2 border-b border-border pb-3">
                <div>
                  <h2 className="text-base font-semibold text-ink">Recent Events</h2>
                  <p className="text-xs text-muted">Latest platform events & status</p>
                </div>
                <Link to="/admin/events" className="btn btn-secondary min-h-9 px-3 text-xs">
                  Moderate
                </Link>
              </div>
              {!(stats.recent_events || []).length ? (
                <EmptyState
                  icon="calendar"
                  title="No events yet"
                  description="Created events across organizations will appear here."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-border text-[11px] uppercase tracking-wider text-muted">
                        <th className="py-2 pr-2 font-semibold">Event</th>
                        <th className="px-2 py-2 font-semibold">Status</th>
                        <th className="py-2 pl-2 text-right font-semibold">Signups</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {stats.recent_events.map((ev) => (
                        <tr key={ev.id}>
                          <td className="py-2.5 pr-2">
                            <p className="truncate font-semibold text-ink">{ev.name}</p>
                            <p className="truncate text-xs text-muted">
                              {ev.organization_name} · {ev.event_date}
                            </p>
                          </td>
                          <td className="px-2 py-2.5">
                            <span
                              className={
                                "rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize " +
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
                          <td className="py-2.5 pl-2 text-right font-medium text-ink">
                            {ev.registrations_count}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>
        </div>
      )}
    </>
  );
}

export function AdminOrganizations() {
  const [orgs, setOrgs] = useState([]);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailData, setDetailData] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 200);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const params = new URLSearchParams();
    if (debouncedSearch) params.set("search", debouncedSearch);
    if (statusFilter !== "all") params.set("status", statusFilter);
    const qs = params.toString();
    api
      .get(`/admin/organizations${qs ? `?${qs}` : ""}`)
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
  }, [debouncedSearch, statusFilter]);

  async function openOrgDetails(orgId) {
    setDetailOpen(true);
    setDetailData(null);
    setDetailError("");
    setDetailLoading(true);
    try {
      const { data } = await api.get(`/admin/organizations/${orgId}`);
      setDetailData(data);
    } catch (err) {
      setDetailError(errorMessage(err, "Unable to load organization details."));
    } finally {
      setDetailLoading(false);
    }
  }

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
      setOrgs((prev) =>
        prev
          .map((item) => (item.id === data.id ? data : item))
          .filter(
            (item) =>
              statusFilter === "all" ||
              (statusFilter === "active" && item.is_active) ||
              (statusFilter === "inactive" && !item.is_active),
          ),
      );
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

  const hasFilters = Boolean(search.trim()) || statusFilter !== "all";

  return (
    <>
      <PageHeading label="Organizations" title="Organization Management">
        Inspect organization accounts, search or filter by status, and activate or deactivate platform access.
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

      <div className="mb-5 grid gap-3 sm:grid-cols-[1fr_13rem]">
        <input
          type="search"
          aria-label="Search organizations"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by organization name or email…"
          className="control"
        />
        <select
          aria-label="Filter organization status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="control"
        >
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      <Card className="p-5">
        {loading ? (
          <Loading>Loading organizations…</Loading>
        ) : orgs.length === 0 ? (
          <EmptyState
            icon="building"
            title={hasFilters ? "No matching organizations" : "No organizations registered"}
            description={
              hasFilters
                ? "Adjust your search query or status filter to view accounts."
                : "Registered organizations will appear here for platform oversight."
            }
            action={
              hasFilters ? (
                <Button
                  onClick={() => {
                    setSearch("");
                    setDebouncedSearch("");
                    setStatusFilter("all");
                  }}
                >
                  Clear filters
                </Button>
              ) : null
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs uppercase tracking-wider text-muted">
                  <th className="py-2.5 pr-3 font-semibold">Organization</th>
                  <th className="px-3 py-2.5 font-semibold">Contact</th>
                  <th className="px-3 py-2.5 font-semibold">Status</th>
                  <th className="px-3 py-2.5 font-semibold">Events</th>
                  <th className="px-3 py-2.5 font-semibold">Registrations</th>
                  <th className="py-2.5 pl-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {orgs.map((org) => (
                  <tr key={org.id} className="align-middle">
                    <td className="py-3 pr-3">
                      <div className="flex items-center gap-3">
                        <OrgAvatar org={org} />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-ink">{org.name}</p>
                          <p className="truncate text-xs text-muted">{org.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-xs text-muted">{org.phone}</td>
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
                    <td className="px-3 py-3 text-ink">
                      {org.events_count}
                      {org.published_events_count > 0 && (
                        <span className="ml-1 text-xs text-muted">
                          ({org.published_events_count} live)
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-ink">{org.registrations_count ?? 0}</td>
                    <td className="py-3 pl-3 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-2">
                        <Button onClick={() => openOrgDetails(org.id)}>
                          View Details
                        </Button>
                        <Button onClick={() => setPending(org)}>
                          {org.is_active ? "Deactivate" : "Activate"}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {detailOpen && (
        <AdminOrgDetailModal
          orgDetail={detailData}
          loading={detailLoading}
          error={detailError}
          onClose={() => setDetailOpen(false)}
        />
      )}

      {pending && (
        <AdminConfirmDialog
          title={
            pending.is_active
              ? "Deactivate organization?"
              : "Activate organization?"
          }
          body={
            pending.is_active
              ? `Deactivating ${pending.name} immediately revokes active sessions, blocks organizer APIs, hides public event pages, and rejects new registrations while preserving records.`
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
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [moderationFilter, setModerationFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailData, setDetailData] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 200);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const params = new URLSearchParams();
    if (debouncedSearch) params.set("search", debouncedSearch);
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (moderationFilter !== "all") params.set("moderation", moderationFilter);
    const qs = params.toString();
    api
      .get(`/admin/events${qs ? `?${qs}` : ""}`)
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
  }, [debouncedSearch, statusFilter, moderationFilter]);

  async function openEventDetails(eventId) {
    setDetailOpen(true);
    setDetailData(null);
    setDetailError("");
    setDetailLoading(true);
    try {
      const { data } = await api.get(`/admin/events/${eventId}`);
      setDetailData(data);
    } catch (err) {
      setDetailError(errorMessage(err, "Unable to load event details."));
    } finally {
      setDetailLoading(false);
    }
  }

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

  const hasFilters =
    Boolean(search.trim()) || statusFilter !== "all" || moderationFilter !== "all";

  return (
    <>
      <PageHeading label="Events" title="Platform Event Moderation">
        Search and filter platform events, inspect event summaries, open live public pages, or enforce moderation takedowns.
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

      <div className="mb-5 grid gap-3 sm:grid-cols-3 lg:grid-cols-[1.4fr_1fr_1fr]">
        <input
          type="search"
          aria-label="Search platform events"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by event or organization name…"
          className="control"
        />
        <select
          aria-label="Filter by event status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="control"
        >
          <option value="all">All publication statuses</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
          <option value="closed">Closed</option>
          <option value="cancelled">Cancelled</option>
          <option value="taken_down">Taken down</option>
        </select>
        <select
          aria-label="Filter by moderation status"
          value={moderationFilter}
          onChange={(e) => setModerationFilter(e.target.value)}
          className="control"
        >
          <option value="all">All moderation states</option>
          <option value="normal">Not moderated</option>
          <option value="taken_down">Taken down</option>
        </select>
      </div>

      <Card className="p-5">
        {loading ? (
          <Loading>Loading platform events…</Loading>
        ) : events.length === 0 ? (
          <EmptyState
            icon="calendar"
            title={hasFilters ? "No matching events" : "No events created yet"}
            description={
              hasFilters
                ? "Clear or adjust your search and filter selections."
                : "Events created by organizations will appear here for review."
            }
            action={
              hasFilters ? (
                <Button
                  onClick={() => {
                    setSearch("");
                    setDebouncedSearch("");
                    setStatusFilter("all");
                    setModerationFilter("all");
                  }}
                >
                  Clear filters
                </Button>
              ) : null
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs uppercase tracking-wider text-muted">
                  <th className="py-2.5 pr-3 font-semibold">Event</th>
                  <th className="px-3 py-2.5 font-semibold">Organization</th>
                  <th className="px-3 py-2.5 font-semibold">Date</th>
                  <th className="px-3 py-2.5 font-semibold">Publication</th>
                  <th className="px-3 py-2.5 font-semibold">Moderation</th>
                  <th className="px-3 py-2.5 font-semibold">Registrations</th>
                  <th className="py-2.5 pl-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {events.map((ev) => (
                  <tr key={ev.id} className="align-middle">
                    <td className="py-3 pr-3">
                      <div className="flex items-center gap-3">
                        <EventThumb ev={ev} />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-ink">{ev.name}</p>
                          <p className="truncate text-xs text-muted">{ev.category}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-muted">
                      {ev.organization_name}
                      {!ev.organization_active && (
                        <span className="ml-1 text-xs font-medium text-red-700">
                          (Inactive)
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-muted">{ev.event_date}</td>
                    <td className="px-3 py-3">
                      <span
                        className={
                          "rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize " +
                          (ev.status === "published"
                            ? "bg-teal-50 text-primary"
                            : "border border-border bg-canvas text-muted")
                        }
                      >
                        {ev.status.replaceAll("_", " ")}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={
                          "rounded-full px-2.5 py-0.5 text-xs font-semibold " +
                          (ev.moderated_by_admin
                            ? "bg-red-50 text-red-700"
                            : "bg-slate-100 text-slate-700")
                        }
                      >
                        {ev.moderated_by_admin ? "Taken down" : "Active"}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-ink">{ev.registrations_count}</td>
                    <td className="py-3 pl-3 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-2">
                        <Button onClick={() => openEventDetails(ev.id)}>
                          View Details
                        </Button>
                        {ev.public_available && (
                          <Link
                            to={ev.public_path}
                            target="_blank"
                            rel="noreferrer"
                            className="btn btn-secondary min-h-9 px-3 text-xs"
                          >
                            Open Public
                          </Link>
                        )}
                        <Button onClick={() => setPending(ev)}>
                          {ev.moderated_by_admin ? "Restore to Draft" : "Take Down"}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {detailOpen && (
        <AdminEventDetailModal
          detail={detailData}
          loading={detailLoading}
          error={detailError}
          onClose={() => setDetailOpen(false)}
        />
      )}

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
