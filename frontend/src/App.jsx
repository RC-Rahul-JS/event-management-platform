import { Component, lazy, Suspense, useEffect, useState } from "react";
import { Navigate, Link, Route, Routes } from "react-router-dom";
import { Button } from "./components/Button";
import { fetchStatus } from "./lib/api";

import { Workspace } from "./components/Workspace";
import { Dashboard } from "./components/Dashboard";
import { Loading, PageHeading } from "./components/UI";
import {
  AdminDashboard,
  AdminEvents,
  AdminLogin,
  AdminOrganizations,
  AdminWorkspace,
} from "./AdminPages";
import { AccountForm } from "./OrganizationPages";
import { ConfirmationPage } from "./ConfirmationPage";
import { EventDetails, EventForm, EventsList } from "./EventPages";
import { PublicEventPage } from "./PublicEventPage";
import { PublishPage } from "./PublishPages";
import { RegistrationFormBuilder } from "./RegistrationFormPages";
import { TicketsPage } from "./TicketPages";

// The editor and draft preview share one bundle, loaded only on these routes.
const LandingPageBuilder = lazy(() =>
  import("./LandingPagePages").then(module => ({ default: module.LandingPageBuilder })),
);
const LandingPagePreview = lazy(() =>
  import("./LandingPagePages").then(module => ({ default: module.LandingPagePreview })),
);

const EventManagementPage = lazy(() =>
  import("./EventManagementPage").then(module => ({ default: module.EventManagementPage })),
);

function EventScreen({ children }) {
  return (
    <Suspense fallback={<div className="p-6"><Loading>Loading event page...</Loading></div>}>
      {children}
    </Suspense>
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
    <section className="panel p-5">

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
      <PageHeading label="Workspace diagnostics" title="System status">
        Check each service independently. Results reflect the most recent check.
      </PageHeading>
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
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route element={<Workspace />}>
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="events" element={<EventsList />} />
          <Route path="events/new" element={<EventForm key="create" />} />
          <Route path="events/:eventId" element={<EventDetails />} />
          <Route
            path="events/:eventId/manage"
            element={
              <EventScreen>
                <EventManagementPage />
              </EventScreen>
            }
          />
          <Route path="events/:eventId/edit" element={<EventForm key="edit" />} />
          <Route
            path="events/:eventId/landing-page"
            element={
              <EventScreen>
                <LandingPageBuilder />
              </EventScreen>
            }
          />
          <Route path="events/:eventId/registration-form" element={<RegistrationFormBuilder />} />
          <Route path="events/:eventId/tickets" element={<TicketsPage />} />
          <Route path="events/:eventId/publish" element={<PublishPage />} />
          <Route path="status" element={<Status />} />
        </Route>
        <Route
          path="events/:eventId/preview"
          element={
            <EventScreen>
              <LandingPagePreview />
            </EventScreen>
          }
        />
        <Route path="event/:slug" element={<PublicEventPage />} />
        <Route path="registration/:receiptToken" element={<ConfirmationPage />} />
        <Route path="login" element={<AccountForm key="login" />} />
        <Route path="register" element={<AccountForm key="register" register />} />
        <Route path="admin/login" element={<AdminLogin />} />
        <Route path="admin" element={<AdminWorkspace />}>
          <Route index element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="dashboard" element={<AdminDashboard />} />
          <Route path="organizations" element={<AdminOrganizations />} />
          <Route path="events" element={<AdminEvents />} />
        </Route>
        <Route
          path="*"
          element={
            <main className="mx-auto max-w-xl px-4 py-16">
              <div className="panel p-6 sm:p-8">
                <PageHeading label="404" title="Page unavailable">
                  This workspace page does not exist.
                </PageHeading>
                <Link to="/" className="account-link">
                  Return to dashboard
                </Link>
              </div>
            </main>
          }
        />
      </Routes>
    </ErrorBoundary>
  );
}
