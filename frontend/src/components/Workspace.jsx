import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Brand, Icon } from "./Icon";
import { Button } from "./Button";
import { ErrorMessage, Loading } from "./UI";
import { api } from "../lib/api";

const links = [
  ["/dashboard", "dashboard", "Dashboard"],
  ["/events", "calendar", "My Events"],
  ["/events/new", "plus", "Create Event"],
];

function pageTitle(pathname) {
  if (pathname === "/status") return "System status";
  if (pathname === "/events/new") return "Create event";
  if (pathname === "/events") return "My events";
  if (/^\/events\/\d+\/landing-page$/.test(pathname)) return "Landing page builder";
  if (/^\/events\/\d+\/registration-form$/.test(pathname)) return "Registration form";
  if (/^\/events\/\d+\/tickets$/.test(pathname)) return "Tickets & capacity";
  if (/^\/events\/\d+\/publish$/.test(pathname)) return "Publish event";
  if (/^\/events\/\d+\/manage$/.test(pathname)) return "Event management";
  if (/^\/events\/\d+\/preview$/.test(pathname)) return "Landing page preview";
  if (/^\/events\/\d+\/edit$/.test(pathname)) return "Edit event";
  if (/^\/events\/\d+$/.test(pathname)) return "Event details";
  return "Dashboard";
}

function Navigation({ close, org, onLogout, busy }) {
  return (
    <div className="flex h-full flex-col overflow-y-auto py-6">
      <div className="px-5 pb-6">
        <Brand />
      </div>
      <nav aria-label="Main navigation" className="flex flex-1 flex-col gap-1 px-3">
        <p className="eyebrow mb-2 px-3 text-muted">Workspace</p>
        {links.map(([to, icon, label]) => (
          <NavLink
            key={to}
            to={to}
            end
            onClick={close}
            className={({ isActive }) => "navitem " + (isActive ? "selected" : "")}
          >
            <Icon name={icon} />
            {label}
          </NavLink>
        ))}
        <div className="mt-auto border-t border-border pt-3">
          <NavLink
            to="/status"
            onClick={close}
            className={({ isActive }) => "navitem " + (isActive ? "selected" : "")}
          >
            <Icon name="activity" />
            System status
          </NavLink>
        </div>
      </nav>
      {org && (
        <div className="mt-3 border-t border-border px-3 pt-3">
          <div className="mb-2 flex items-center gap-2.5 px-3">
            <img
              src={`/api/organizations/${org.id}/logo`}
              alt=""
              className="h-7 w-7 shrink-0 rounded border border-border object-contain"
            />
            <span className="truncate text-xs font-medium text-muted">
              {org.name}
            </span>
          </div>
          <Button
            className="w-full justify-start"
            aria-label="Sign out"
            disabled={busy}
            onClick={() => {
              if (close) close();
              onLogout();
            }}
          >
            <Icon name="logout" size={15} />
            <span>{busy ? "Signing out…" : "Sign out"}</span>
          </Button>
        </div>
      )}
    </div>
  );
}
export function Sidebar({ dialog, org, onLogout, busy }) {
  return (
    <>
      <aside className="sticky top-0 hidden h-screen flex-col border-r border-border bg-white lg:flex">
        <Navigation org={org} onLogout={onLogout} busy={busy} />
      </aside>
      <dialog
        ref={dialog}
        aria-label="Workspace navigation"
        className="drawer"
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        <div className="relative h-full bg-white">
          <button
            aria-label="Close navigation"
            className="absolute right-3 top-5 p-2"
            onClick={() => dialog.current.close()}
          >
            <Icon name="close" />
          </button>
          <Navigation
            close={() => dialog.current.close()}
            org={org}
            onLogout={onLogout}
            busy={busy}
          />
        </div>
      </dialog>
    </>
  );
}
function Header({ org, title, onMenu }) {
  return (
    <header className="flex min-h-16 items-center gap-3 border-b border-border bg-white px-4 sm:px-7">
      <button
        aria-label="Open navigation"
        aria-haspopup="dialog"
        className="btn btn-secondary px-2 lg:hidden"
        onClick={onMenu}
      >
        <Icon name="menu" />
      </button>
      <div className="flex min-w-0 items-center gap-2 text-sm font-medium">
        <span className="hidden text-muted sm:inline">Workspace</span>
        <span className="hidden text-slate-300 sm:inline">/</span>
        {title}
      </div>
      <div className="ml-auto flex min-w-0 items-center gap-2">
        {org ? (
          <>
            <img
              src={`/api/organizations/${org.id}/logo`}
              alt=""
              className="h-8 w-8 rounded-md border border-border object-contain"
            />
            <span className="hidden max-w-48 truncate text-sm font-medium sm:block">
              {org.name}
            </span>
          </>
        ) : (
          <Link to="/login" className="account-link">
            Sign in
          </Link>
        )}
      </div>
    </header>
  );
}
export function Workspace() {
  const navigate = useNavigate(),
    { pathname } = useLocation(),
    dialog = useRef(null);
  const [org, setOrg] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [attempt, setAttempt] = useState(0);
  const diagnostic = pathname === "/status";
  useEffect(() => {
    let active = true;
    api
      .get("/auth/me")
      .then(({ data }) => {
        if (active) {
          setOrg(data);
          setError("");
        }
      })
      .catch((err) => {
        if (!active) return;
        setOrg(null);
        if (!diagnostic && err.response?.status === 401)
          navigate("/login", { replace: true });
        else if (!diagnostic)
          setError("Unable to load your organization. Please try again.");
      });
    return () => {
      active = false;
    };
  }, [diagnostic, navigate, attempt]);
  async function logout() {
    setBusy(true);
    setError("");
    try {
      await api.post("/auth/logout");
      navigate("/login", { replace: true });
    } catch (err) {
      if (err.response?.status === 401) navigate("/login", { replace: true });
      else setError("Could not sign out. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      <a className="skip" href="#workspace-content">
        Skip to content
      </a>
      <Sidebar dialog={dialog} org={org} onLogout={logout} busy={busy} />
      <div className="min-w-0">
        <Header
          org={org}
          title={pageTitle(pathname)}
          onMenu={() => dialog.current.showModal()}
        />
        <main
          id="workspace-content"
          tabIndex="-1"
          className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-7 lg:px-9 lg:py-8"
        >
          <ErrorMessage>{error}</ErrorMessage>
          {org || diagnostic ? (
            <Outlet context={org} />
          ) : error ? (
            <Button
              onClick={() => {
                setError("");
                setAttempt((a) => a + 1);
              }}
            >
              Retry
            </Button>
          ) : (
            <Loading>Checking your session…</Loading>
          )}
        </main>
      </div>
    </div>
  );
}
