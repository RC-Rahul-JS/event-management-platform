import { useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { Button } from "./Button";
import { Card, EmptyState, ErrorMessage, Loading, PageHeading } from "./UI";
import { Icon } from "./Icon";
import { api } from "../lib/api";

function formatTime(value) {
  return value ? value.slice(0, 5) : "";
}

function EventRow({ event }) {
  const locationText =
    event.event_type === "online" ? event.online_event_url : event.venue;
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4 last:border-b-0">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/events/${event.id}`}
            className="truncate font-semibold text-ink hover:text-primary hover:underline"
          >
            {event.name}
          </Link>
          <span className="rounded-full bg-teal-50 px-2 py-0.5 text-xs font-medium capitalize text-primary">
            {event.event_type}
          </span>
          <span className="rounded-full border border-border px-2 py-0.5 text-xs capitalize text-muted">
            {event.status}
          </span>
        </div>
        <p className="mt-1 text-xs text-muted">
          {event.event_date} · {formatTime(event.start_time)}–{formatTime(event.end_time)} · {event.category} · {event.registrations_count ?? 0} registered
        </p>
        {locationText && (
          <p className="mt-0.5 truncate text-xs text-muted">{locationText}</p>
        )}
      </div>
      <div className="flex items-center gap-2">
        <Link to={`/events/${event.id}/manage`} className="btn btn-primary min-h-9 px-3 text-xs">
          Manage
        </Link>
        <Link to={`/events/${event.id}`} className="btn btn-secondary min-h-9 px-3 text-xs">
          View
        </Link>
        <Link to={`/events/${event.id}/edit`} className="btn btn-secondary min-h-9 px-3 text-xs">
          <Icon name="edit" size={14} />
          Edit
        </Link>
      </div>
    </li>
  );
}

export function Dashboard() {
  const org = useOutletContext();
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api
      .get("/dashboard")
      .then(({ data }) => {
        if (active) setSummary(data);
      })
      .catch(() => {
        if (active) setError("Unable to load dashboard activity. Please try again.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  const stats = summary?.stats || {
    total_events: 0,
    active_events: 0,
    upcoming_count: 0,
    past_count: 0,
    total_registrations: 0,
  };
  const upcoming = summary?.upcoming_events || [];
  const past = summary?.past_events || [];
  const recentRegistrations = summary?.recent_registrations || [];

  return (
    <>
      <PageHeading
        label="Organizer workspace"
        title="Dashboard"
        action={
          <Link to="/events/new" className="btn btn-primary">
            <Icon name="plus" size={16} />
            Create event
          </Link>
        }
      >
        Your organization, event totals and upcoming schedule in one place.
      </PageHeading>

      <section className="org-banner relative isolate flex flex-wrap items-center justify-between gap-4 overflow-hidden rounded-xl bg-[#104f4b] p-5 text-white sm:p-7">
        <svg
          aria-hidden="true"
          viewBox="0 0 290 160"
          className="absolute inset-y-0 right-0 -z-10 h-full w-auto opacity-30"
          fill="none"
          stroke="#82cab7"
        >
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <path
              key={i}
              d={`M${110 + i * 23} -30 L${44 + i * 23} 90 Q${26 + i * 23} 126 ${65 + i * 23} 126 H310`}
            />
          ))}
        </svg>
        <div className="flex min-w-0 items-center gap-4">
          <img
            className="h-14 w-14 shrink-0 rounded-xl border border-white/20 bg-white object-contain sm:h-16 sm:w-16"
            src={`/api/organizations/${org.id}/logo`}
            alt={org.name + " logo"}
          />
          <div className="min-w-0">
            <p className="eyebrow text-teal-100">Organization</p>
            <h2 className="mt-1 break-words text-xl font-semibold sm:text-2xl">
              {org.name}
            </h2>
          </div>
        </div>
        <Link
          to="/events"
          className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/30 bg-white/10 px-3.5 text-sm font-semibold text-white hover:bg-white/20"
        >
          Manage events
          <Icon name="arrow" size={15} />
        </Link>
      </section>

      <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Total events", stats.total_events, "calendar", "All created events"],
          ["Active events", stats.active_events, "activity", "Published & upcoming"],
          ["Total registrations", stats.total_registrations, "users", "Confirmed participants"],
          ["Past events", stats.past_count, "clock", `${stats.upcoming_count} upcoming`],
        ].map(([label, value, icon, caption]) => (
          <Card key={label} className="p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                {label}
              </p>
              <span className="icon-box">
                <Icon name={icon} size={16} />
              </span>
            </div>
            <p className="mt-3 text-3xl font-semibold tracking-tight text-ink">
              {loading ? "—" : value}
            </p>
            <p className="mt-1 text-xs text-muted">{caption}</p>
          </Card>
        ))}
      </div>

      {error && (
        <div className="mt-4">
          <ErrorMessage>{error}</ErrorMessage>
          <Button onClick={() => setAttempt((a) => a + 1)}>Retry</Button>
        </div>
      )}

      <div className="mt-5 grid items-start gap-5 xl:grid-cols-[1.45fr_1fr]">
        <div className="grid gap-5">
          <Card>
            <div className="card-head justify-between">
              <span className="flex items-center gap-2.5">
                <span className="icon-box">
                  <Icon name="calendar" />
                </span>
                <h2>Upcoming events</h2>
              </span>
              <Link to="/events" className="account-link text-xs">
                View all
              </Link>
            </div>
            {loading ? (
              <div className="p-6">
                <Loading>Loading events…</Loading>
              </div>
            ) : upcoming.length > 0 ? (
              <ul>
                {upcoming.map((ev) => (
                  <EventRow key={ev.id} event={ev} />
                ))}
              </ul>
            ) : (
              <EmptyState
                title="No upcoming events"
                description="Create your next event to schedule its date, location and organizer contact details."
                action={
                  <Link to="/events/new" className="btn btn-primary">
                    <Icon name="plus" size={16} />
                    Create event
                  </Link>
                }
              />
            )}
          </Card>

          <Card>
            <div className="card-head">
              <span className="icon-box">
                <Icon name="clock" />
              </span>
              <h2>Past events</h2>
            </div>
            {loading ? (
              <div className="p-6">
                <Loading>Loading past events…</Loading>
              </div>
            ) : past.length > 0 ? (
              <ul>
                {past.map((ev) => (
                  <EventRow key={ev.id} event={ev} />
                ))}
              </ul>
            ) : (
              <p className="px-5 py-6 text-sm text-muted">
                Completed events will appear here after their scheduled end time.
              </p>
            )}
          </Card>
        </div>

        <div className="grid gap-5">
          <Card>
            <div className="card-head">
              <span className="icon-box">
                <Icon name="users" />
              </span>
              <h2>Recent registrations</h2>
            </div>
            {recentRegistrations.length > 0 ? (
              <ul>
                {recentRegistrations.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3 text-sm last:border-b-0"
                  >
                    <div className="min-w-0">
                      <Link
                        to={`/events/${item.event_id}/manage`}
                        className="block truncate font-semibold text-ink hover:text-primary hover:underline"
                      >
                        {item.participant_name || item.participant_email || item.registration_id}
                      </Link>
                      <p className="truncate text-xs text-muted">
                        {item.event_name} · {item.ticket_category_name}
                      </p>
                    </div>
                    <Link
                      to={`/events/${item.event_id}/manage`}
                      className="shrink-0 rounded-full bg-teal-50 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-primary hover:bg-teal-100"
                    >
                      {item.registration_id}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-6 text-sm leading-6 text-muted">
                No participant registrations yet. Published events will list recent signups here.
              </p>
            )}
          </Card>

          <Card>
            <div className="card-head">
              <span className="icon-box">
                <Icon name="building" />
              </span>
              <h2>Organization profile</h2>
            </div>
            <div className="space-y-4 p-5 text-sm">
              <p className="whitespace-pre-line break-words leading-6 text-muted">
                {org.description}
              </p>
              <dl className="grid gap-3 border-t border-border pt-4">
                {[
                  ["mail", "Email", org.email],
                  ["phone", "Phone", org.phone],
                ].map(([icon, label, value]) => (
                  <div key={label} className="flex items-start gap-3">
                    <Icon name={icon} className="mt-1 shrink-0 text-muted" />
                    <div className="min-w-0">
                      <dt className="text-xs text-muted">{label}</dt>
                      <dd className="break-words font-medium">{value}</dd>
                    </div>
                  </div>
                ))}
              </dl>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
