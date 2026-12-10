import { Component, useEffect, useState } from "react";
import { NavLink, Link, Outlet, Route, Routes } from "react-router-dom";
import { Button } from "./components/Button";
import { fetchStatus } from "./lib/api";

import { AccountForm, Dashboard } from "./OrganizationPages";

function Layout() {
  return (
    <div className="min-h-screen md:grid md:grid-cols-[15rem_1fr]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:bg-white"
      >
        Skip to content
      </a>
      <aside className="bg-[#143b35] p-6 text-white">
        <Link
          to="/"
          className="inline-flex items-center gap-3 text-xl font-bold"
        >

          EventFlow
        </Link>
        <nav
          aria-label="Workspace"
          className="mt-6 flex flex-wrap gap-2 md:mt-14 md:flex-col"
        >
          {[
            ["/", "Overview"],
            ["/dashboard", "Dashboard"],
            ["/status", "System status"],
          ].map(([to, label]) => (
            <NavLink
              key={to}
              to={to}
              end
              className={({ isActive }) =>
                "flex items-center gap-2 rounded-lg px-3 py-2 text-sm " +
                (isActive
                  ? "bg-white text-ink font-semibold"
                  : "hover:bg-white/10")
              }
            >

              {label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <main
        id="main"
        tabIndex="-1"
        className="mx-auto w-full max-w-5xl p-6 sm:p-10 lg:p-16"
      >
        <Outlet />
      </main>
    </div>
  );
}

function Heading({ label, title, children }) {
  return (
    <header className="mb-8">
      <p className="eyebrow text-primary">{label}</p>
      <h1 className="mt-3 text-4xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-3 max-w-xl text-muted">{children}</p>
    </header>
  );
}
function Overview() {
  return (
    <>
      <Heading label="Organizer workspace" title="Overview">
        Your starting point for event operations.
      </Heading>
      <section className="panel">

        <h2 className="text-xl font-semibold">Organization access</h2>
        <Link className="mt-3 inline-block font-semibold text-primary underline" to="/dashboard">Open your dashboard</Link>
        <p className="mt-2 max-w-lg text-muted">
          Event creation and registration will be available in a later phase.
          You can check the connection to the API and database now.
        </p>
        <Link
          to="/status"
          className="mt-5 inline-flex items-center gap-2 font-semibold text-primary underline"
        >
          View system status
        </Link>
      </section>
    </>
  );
}
export function ServiceCard({ name, path, expected }) {
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchStatus(path, expected)
      .then(() => { if (active) setMessage("Connected"); })
      .catch((err) => { if (active) setMessage(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [path, expected, attempt]);
  return (
    <section className="panel">

      <h2 className="text-xl font-semibold">{name}</h2>
      <p role="status" className="my-4 min-h-6 text-muted">
        {loading ? "Checking connection..." : message}
      </p>
      <Button
        disabled={loading}
        onClick={() => setAttempt(attempt + 1)}
      >

        Check again<span className="sr-only"> for {name}</span>
      </Button>
    </section>
  );
}
function Status() {
  return (
    <>
      <Heading label="Workspace diagnostics" title="System status">
        Check each service independently. Results reflect the most recent check.
      </Heading>
      <div className="grid gap-4 sm:grid-cols-2">
        <ServiceCard
          name="Application API"
          path="/health"
          expected="ok"
        />
        <ServiceCard
          name="MySQL"
          path="/ready"
          expected="ready"
        />
      </div>
    </>
  );
}
class ErrorBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <main className="panel m-8">
        <h1>Unable to display this page</h1>
        <a className="underline" href="/">
          Reload workspace
        </a>
      </main>
    ) : (
      this.props.children
    );
  }
}
export function App() {
  return (
    <ErrorBoundary>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Overview />} />
          <Route path="login" element={<AccountForm key="login" />} />
          <Route path="register" element={<AccountForm key="register" register />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="status" element={<Status />} />
          <Route
            path="*"
            element={
              <>
                <Heading label="404" title="Page unavailable">
                  This workspace page does not exist.
                </Heading>
                <Link to="/" className="underline">
                  Return to overview
                </Link>
              </>
            }
          />
        </Route>
      </Routes>
    </ErrorBoundary>
  );
}
