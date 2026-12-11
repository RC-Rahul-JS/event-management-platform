import { useEffect, useRef, useState } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useOutletContext,
  useParams,
} from "react-router-dom";
import { Button } from "./components/Button";
import { Input, Textarea } from "./components/FormFields";
import { Icon } from "./components/Icon";
import { Card, EmptyState, ErrorMessage, Loading, PageHeading } from "./components/UI";
import { api } from "./lib/api";

const CATEGORIES = [
  "Conference",
  "Workshop",
  "Meetup",
  "Hackathon",
  "Webinar",
  "Cultural",
  "Sports",
  "Community",
];

const WORKFLOW_STEPS = [
  "Event Details",
  "Landing Page",
  "Registration Form",
  "Tickets",
  "Publish",
];

function errorMessage(err, fallback) {
  return err.response?.data?.error?.message || fallback;
}

function imageError(file, label) {
  if (!file || file.size === 0) return "";
  if (!["image/jpeg", "image/png"].includes(file.type) || file.size > 2 * 1024 * 1024) {
    return `Choose a PNG or JPEG ${label} up to 2 MiB.`;
  }
  return "";
}

function formatTime(value) {
  return value ? value.slice(0, 5) : "";
}

export function WorkflowSteps({ activeStep = 1, eventId = null, dirty = false }) {
  function confirmLeave(e) {
    if (dirty && !window.confirm("You have unsaved changes. Leave this step without saving?")) {
      e.preventDefault();
    }
  }

  return (
    <nav aria-label="Event setup steps" className="mb-5">
      <ol className="grid gap-2 sm:grid-cols-5">
        {WORKFLOW_STEPS.map((step, idx) => {
          const stepNumber = idx + 1;
          const active = stepNumber === activeStep;
          const target =
            eventId && stepNumber === 1
              ? `/events/${eventId}/edit`
              : eventId && stepNumber === 2
                ? `/events/${eventId}/landing-page`
                : eventId && stepNumber === 3
                  ? `/events/${eventId}/registration-form`
                  : eventId && stepNumber === 4
                    ? `/events/${eventId}/tickets`
                    : eventId && stepNumber === 5
                      ? `/events/${eventId}/publish`
                      : null;
          const cardClass =
            "block rounded-lg border px-3 py-2.5 text-xs " +
            (active
              ? "border-primary bg-teal-50 font-semibold text-primary"
              : target
                ? "border-border bg-white text-ink hover:border-primary"
                : "cursor-not-allowed border-dashed border-border bg-slate-50 text-muted opacity-70");
          return (
            <li key={step} aria-current={active ? "step" : undefined}>
              {target ? (
                <Link to={target} onClick={active ? undefined : confirmLeave} className={cardClass}>
                  <span className="block text-[10px] uppercase tracking-wider">
                    Step {stepNumber}
                  </span>
                  <span className="mt-0.5 block">{step}</span>
                </Link>
              ) : (
                <div className={cardClass}>
                  <span className="block text-[10px] uppercase tracking-wider">
                    Step {stepNumber}
                  </span>
                  <span className="mt-0.5 block">{step}</span>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {!eventId && (
        <p className="mt-2 text-xs text-muted">
          Save Step 1 (Event Details) first to unlock Steps 2–5 (Landing Page, Registration Form, Tickets, Publish).
        </p>
      )}
    </nav>
  );
}

export function EventStepFooter({
  eventId,
  prevTo = null,
  prevLabel = "",
  nextTo = null,
  nextLabel = "",
  dirty = false,
}) {
  function confirmLeave(e) {
    if (dirty && !window.confirm("You have unsaved changes. Leave this step without saving?")) {
      e.preventDefault();
    }
  }

  return (
    <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
      <div className="flex flex-wrap items-center gap-2">
        <Link to="/events" onClick={confirmLeave} className="btn btn-secondary">
          Back to Events
        </Link>
        {eventId && (
          <Link to={`/events/${eventId}/manage`} onClick={confirmLeave} className="btn btn-secondary">
            Manage Event
          </Link>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {prevTo && (
          <Link to={prevTo} onClick={confirmLeave} className="btn btn-secondary">
            ← {prevLabel}
          </Link>
        )}
        {nextTo && (
          <Link to={nextTo} onClick={confirmLeave} className="btn btn-primary">
            {nextLabel} →
          </Link>
        )}
      </div>
    </div>
  );
}

function DeleteDialog({ event, busy, onCancel, onConfirm }) {
  useEffect(() => {
    if (!event) return;
    function onKeyDown(e) {
      if (e.key === "Escape" && !busy) onCancel();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [event, busy, onCancel]);

  if (!event) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-dialog-title"
      onClick={() => {
        if (!busy) onCancel();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl border border-border bg-white p-6 shadow-xl"
      >
        <h2 id="delete-dialog-title" className="text-lg font-semibold text-ink">
          Delete event?
        </h2>
        <p className="mt-2 text-sm leading-6 text-muted">
          This permanently removes <strong className="text-ink">{event.name}</strong> and its uploaded media.
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button disabled={busy} onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="primary" disabled={busy} onClick={onConfirm}>
            {busy ? "Deleting…" : "Confirm delete"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function ImagePicker({
  id,
  label,
  help,
  preview,
  fileName,
  existingUrl,
  removed,
  onSelect,
  onToggleRemove,
}) {
  const displayUrl = preview || (!removed ? existingUrl : "");
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      <div className="relative flex items-center gap-3 rounded-lg border border-dashed border-slate-400 bg-canvas p-3 focus-within:ring-2 focus-within:ring-primary">
        {displayUrl ? (
          <img
            src={displayUrl}
            alt={`${label} preview`}
            className="h-12 w-16 shrink-0 rounded-md border border-border bg-white object-cover"
          />
        ) : (
          <span className="icon-box h-12 w-12">
            <Icon name="upload" />
          </span>
        )}
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-primary">
            {fileName || (displayUrl ? "Replace image" : "Choose image (optional)")}
          </p>
          <p id={`${id}-help`} className="text-xs leading-5 text-muted">
            {help}
          </p>
        </div>
        <input
          id={id}
          type="file"
          accept="image/png,image/jpeg"
          aria-describedby={`${id}-help`}
          onChange={onSelect}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </div>
      {existingUrl && !preview && (
        <label className="mt-2 inline-flex items-center gap-2 text-xs text-muted">
          <input
            type="checkbox"
            checked={removed}
            onChange={(e) => onToggleRemove(e.target.checked)}
          />
          Remove current {label.toLowerCase()}
        </label>
      )}
    </div>
  );
}

function EventActionMenu({ ev, onCopy, copied }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    function onDocClick(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    function onKeyDown(e) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const isTakenDown = ev.status === "taken_down" || ev.moderated_by_admin;
  const isPublished = ev.status === "published" && !isTakenDown;

  return (
    <div ref={wrapRef} className="relative">
      <Button
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        More ▾
      </Button>
      {open && (
        <div
          role="menu"
          className="absolute bottom-full right-0 z-30 mb-1.5 w-52 rounded-xl border border-border bg-white p-1.5 text-sm shadow-lg"
        >
          <Link
            role="menuitem"
            to={`/events/${ev.id}/landing-page`}
            onClick={() => setOpen(false)}
            className="block rounded-lg px-3 py-2 text-xs font-medium text-ink hover:bg-canvas hover:text-primary"
          >
            Landing Page Builder
          </Link>
          <Link
            role="menuitem"
            to={`/events/${ev.id}/preview`}
            onClick={() => setOpen(false)}
            className="block rounded-lg px-3 py-2 text-xs font-medium text-ink hover:bg-canvas hover:text-primary"
          >
            Preview Landing Page
          </Link>
          <Link
            role="menuitem"
            to={`/events/${ev.id}/registration-form`}
            onClick={() => setOpen(false)}
            className="block rounded-lg px-3 py-2 text-xs font-medium text-ink hover:bg-canvas hover:text-primary"
          >
            Registration Form
          </Link>
          <Link
            role="menuitem"
            to={`/events/${ev.id}/tickets`}
            onClick={() => setOpen(false)}
            className="block rounded-lg px-3 py-2 text-xs font-medium text-ink hover:bg-canvas hover:text-primary"
          >
            Tickets &amp; Capacity
          </Link>
          {isTakenDown ? (
            <div className="mt-1 border-t border-border px-3 py-2 text-[11px] font-medium text-red-700">
              Taken down by admin — cannot publish
            </div>
          ) : (
            <Link
              role="menuitem"
              to={`/events/${ev.id}/publish`}
              onClick={() => setOpen(false)}
              className="block rounded-lg px-3 py-2 text-xs font-medium text-ink hover:bg-canvas hover:text-primary"
            >
              {isPublished ? "Publishing Controls" : "Publish Event"}
            </Link>
          )}
          {isPublished && ev.slug && (
            <div className="mt-1 border-t border-border pt-1">
              <Link
                role="menuitem"
                to={`/event/${ev.slug}`}
                target="_blank"
                rel="noreferrer"
                onClick={() => setOpen(false)}
                className="block rounded-lg px-3 py-2 text-xs font-semibold text-primary hover:bg-teal-50"
              >
                Open Public Event
              </Link>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onCopy(ev);
                  setOpen(false);
                }}
                className="block w-full rounded-lg px-3 py-2 text-left text-xs font-medium text-ink hover:bg-canvas hover:text-primary"
              >
                {copied ? "Copied Public URL" : "Copy Public URL"}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function EventsList() {
  const location = useLocation();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [events, setEvents] = useState([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(location.state?.notice || "");
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 200);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let active = true;
    setRefreshing(true);
    setError("");
    const params = new URLSearchParams();
    if (debouncedSearch) params.set("search", debouncedSearch);
    if (statusFilter !== "all") params.set("status", statusFilter);
    const qs = params.toString();
    api
      .get(`/events${qs ? `?${qs}` : ""}`)
      .then(({ data }) => {
        if (active) setEvents(data);
      })
      .catch((err) => {
        if (active) setError(errorMessage(err, "Unable to load events. Please try again."));
      })
      .finally(() => {
        if (active) {
          setInitialLoading(false);
          setRefreshing(false);
        }
      });
    return () => {
      active = false;
    };
  }, [debouncedSearch, statusFilter, attempt]);

  const hasFilters = Boolean(search.trim()) || statusFilter !== "all";

  async function copyPublicLink(ev) {
    if (!ev?.slug) return;
    const url = `${window.location.origin}/event/${ev.slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(ev.id);
      setNotice(`Copied public link for "${ev.name}".`);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setNotice(`Public link: ${url}`);
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    setError("");
    try {
      await api.delete(`/events/${pendingDelete.id}`);
      setEvents((prev) => prev.filter((item) => item.id !== pendingDelete.id));
      setPendingDelete(null);
      setNotice("Event deleted.");
    } catch (err) {
      setError(errorMessage(err, "Could not delete the event. Please try again."));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <PageHeading
        label="Event management"
        title="My events"
        action={
          <Link to="/events/new" className="btn btn-primary">
            <Icon name="plus" size={16} />
            Create event
          </Link>
        }
      >
        Create, search, inspect and maintain events owned by your organization.
      </PageHeading>

      {notice && (
        <p
          role="status"
          className="mb-4 rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-medium text-teal-900"
        >
          {notice}
        </p>
      )}

      <div className="mb-5 grid gap-3 sm:grid-cols-[1fr_13rem]">
        <input
          type="search"
          aria-label="Search events"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by event name, category or venue…"
          className="control"
        />
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="control"
        >
          <option value="all">All statuses</option>
          <option value="draft">Draft</option>
          <option value="published">Published</option>
          <option value="closed">Closed</option>
          <option value="cancelled">Cancelled</option>
          <option value="taken_down">Taken down</option>
        </select>
      </div>

      {refreshing && !initialLoading && (
        <p role="status" className="mb-3 text-xs text-muted">
          Updating list…
        </p>
      )}

      <ErrorMessage>{error}</ErrorMessage>

      {initialLoading ? (
        <Card className="p-6">
          <Loading>Loading your events…</Loading>
        </Card>
      ) : error && events.length === 0 ? (
        <Button onClick={() => setAttempt((a) => a + 1)}>Retry</Button>
      ) : events.length === 0 ? (
        <Card>
          {hasFilters ? (
            <EmptyState
              title="No matching events"
              description="No events match your current search or status filter."
              action={
                <Button
                  onClick={() => {
                    setSearch("");
                    setDebouncedSearch("");
                    setStatusFilter("all");
                  }}
                >
                  Clear filters
                </Button>
              }
            />
          ) : (
            <EmptyState
              title="No events found"
              description="Create an event to configure its details, location, organizer info, banner and logo."
              action={
                <Link to="/events/new" className="btn btn-primary">
                  <Icon name="plus" size={16} />
                  Create event
                </Link>
              }
            />
          )}
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {events.map((ev) => {
            const thumb = ev.has_banner
              ? `/api/events/${ev.id}/banner`
              : ev.has_logo
                ? `/api/events/${ev.id}/logo`
                : "";
            return (
              <Card key={ev.id} className="flex flex-col overflow-hidden">
                {thumb ? (
                  <img
                    src={thumb}
                    alt={`${ev.name} thumbnail`}
                    className="h-36 w-full border-b border-border bg-canvas object-cover"
                  />
                ) : (
                  <div className="flex h-20 items-center justify-between border-b border-border bg-teal-50 px-5">
                    <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                      {ev.category}
                    </span>
                    <Icon name="calendar" className="text-primary" />
                  </div>
                )}
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-start gap-3">
                    {ev.has_logo && (
                      <img
                        src={`/api/events/${ev.id}/logo`}
                        alt={`${ev.name} logo`}
                        className="h-11 w-11 shrink-0 rounded-lg border border-border bg-white object-contain"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="truncate text-lg font-semibold text-ink">
                          {ev.name}
                        </h2>
                        <span className="rounded-full bg-teal-50 px-2 py-0.5 text-xs font-medium capitalize text-primary">
                          {ev.event_type}
                        </span>
                        <span className="rounded-full border border-border px-2 py-0.5 text-xs capitalize text-muted">
                          {ev.status}
                        </span>
                        <span className="rounded-full border border-border px-2 py-0.5 text-xs text-muted">
                          {ev.registrations_count ?? 0} registered
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-medium text-primary">
                        {ev.category}
                      </p>
                    </div>
                  </div>

                  <p className="mt-3 line-clamp-2 text-sm leading-6 text-muted">
                    {ev.description}
                  </p>

                  <dl className="mt-4 grid gap-2 border-t border-border pt-3 text-xs text-muted">
                    <div className="flex items-center gap-2">
                      <Icon name="calendar" size={14} />
                      <span>
                        {ev.event_date} · {formatTime(ev.start_time)}–{formatTime(ev.end_time)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Icon name={ev.event_type === "online" ? "globe" : "mapPin"} size={14} />
                      <span className="truncate">
                        {ev.event_type === "online" ? ev.online_event_url : ev.venue}
                      </span>
                    </div>
                  </dl>

                  <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-border pt-4">
                    <Link to={`/events/${ev.id}/manage`} className="btn btn-primary">
                      Manage Event
                    </Link>
                    <Link to={`/events/${ev.id}`} className="btn btn-secondary">
                      View
                    </Link>
                    <Link to={`/events/${ev.id}/edit`} className="btn btn-secondary">
                      <Icon name="edit" size={15} />
                      Edit
                    </Link>
                    <EventActionMenu
                      ev={ev}
                      onCopy={copyPublicLink}
                      copied={copiedId === ev.id}
                    />
                    <Button onClick={() => setPendingDelete(ev)}>
                      <Icon name="trash" size={15} />
                      Delete
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <DeleteDialog
        event={pendingDelete}
        busy={deleting}
        onCancel={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
      />
    </>
  );
}

export function EventDetails() {
  const { eventId } = useParams();
  const navigate = useNavigate();
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api
      .get(`/events/${eventId}`)
      .then(({ data }) => {
        if (active) setEvent(data);
      })
      .catch((err) => {
        if (active) setError(errorMessage(err, "Unable to load event details."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [eventId]);

  async function confirmDelete() {
    setDeleting(true);
    setError("");
    try {
      await api.delete(`/events/${eventId}`);
      navigate("/events", { replace: true, state: { notice: "Event deleted." } });
    } catch (err) {
      setError(errorMessage(err, "Could not delete the event."));
      setConfirmOpen(false);
    } finally {
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <Card className="p-6">
        <Loading>Loading event details…</Loading>
      </Card>
    );
  }

  if (error || !event) {
    return (
      <Card className="p-6">
        <ErrorMessage>{error || "Event not found."}</ErrorMessage>
        <Link to="/events" className="btn btn-secondary mt-2">
          Back to events
        </Link>
      </Card>
    );
  }

  return (
    <>
      <PageHeading
        label={`${event.category} · ${event.status.replaceAll("_", " ")}`}
        title={event.name}
        action={
          <div className="flex flex-wrap gap-2">
            <Link to="/events" className="btn btn-secondary">
              Back to events
            </Link>
            <Link to={`/events/${event.id}/manage`} className="btn btn-primary">
              Manage &amp; Participants
            </Link>
            {event.status === "published" && !event.moderated_by_admin && event.slug && (
              <Link
                to={`/event/${event.slug}`}
                target="_blank"
                rel="noreferrer"
                className="btn btn-secondary"
              >
                <Icon name="globe" size={15} />
                Open Public Event
              </Link>
            )}
            <Link to={`/events/${event.id}/edit`} className="btn btn-secondary">
              <Icon name="edit" size={15} />
              Edit event
            </Link>
            <Button onClick={() => setConfirmOpen(true)}>
              <Icon name="trash" size={15} />
              Delete
            </Button>
          </div>
        }
      >
        Event details are saved. Use the workflow steps below to build your landing page, form, tickets, or publish.
      </PageHeading>

      <WorkflowSteps activeStep={1} eventId={event.id} />

      <Card className="overflow-hidden">
        {event.has_banner && (
          <img
            src={`/api/events/${event.id}/banner`}
            alt={`${event.name} banner`}
            className="h-56 w-full border-b border-border object-cover"
          />
        )}
        <div className="space-y-6 p-6">
          <div className="flex flex-wrap items-center gap-4">
            {event.has_logo && (
              <img
                src={`/api/events/${event.id}/logo`}
                alt={`${event.name} logo`}
                className="h-16 w-16 rounded-xl border border-border bg-white object-contain"
              />
            )}
            <div className="flex flex-wrap gap-2">
              <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold capitalize text-primary">
                {event.event_type}
              </span>
              <span className="rounded-full border border-border px-3 py-1 text-xs font-medium capitalize text-muted">
                Status: {event.status}
              </span>
              <span className="rounded-full border border-border px-3 py-1 text-xs font-medium text-muted">
                Registrations: {event.registrations_count ?? 0}
              </span>
            </div>
          </div>

          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">
              Description
            </h2>
            <p className="mt-2 whitespace-pre-line text-sm leading-6 text-ink">
              {event.description}
            </p>
          </div>

          <dl className="grid gap-4 border-t border-border pt-5 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted">Date & time</dt>
              <dd className="mt-1 font-medium">
                {event.event_date} · {formatTime(event.start_time)}–{formatTime(event.end_time)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">
                {event.event_type === "online" ? "Online event URL" : "Venue"}
              </dt>
              <dd className="mt-1 break-words font-medium">
                {event.event_type === "online"
                  ? event.online_event_url
                  : event.venue}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Organizer</dt>
              <dd className="mt-1 font-medium">{event.organizer_name}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Contact</dt>
              <dd className="mt-1 font-medium">
                {event.contact_email} · {event.contact_phone}
              </dd>
            </div>
            {event.promo_video_url && (
              <div className="sm:col-span-2">
                <dt className="text-xs text-muted">Promotional video URL</dt>
                <dd className="mt-1 break-all font-medium">
                  <a
                    href={event.promo_video_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="account-link"
                  >
                    {event.promo_video_url}
                  </a>
                </dd>
              </div>
            )}
          </dl>

          {event.gallery_images?.length > 0 && (
            <div className="border-t border-border pt-5">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">
                Additional Event Images
              </h2>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {event.gallery_images.map((fn) => (
                  <img
                    key={fn}
                    src={`/api/events/${event.id}/gallery/${fn}`}
                    alt={`${event.name} gallery`}
                    className="h-28 w-full rounded-lg border border-border object-cover"
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </Card>

      <DeleteDialog
        event={confirmOpen ? event : null}
        busy={deleting}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={confirmDelete}
      />
    </>
  );
}

const emptyForm = {
  name: "",
  category: "",
  description: "",
  event_date: "",
  start_time: "",
  end_time: "",
  event_type: "offline",
  venue: "",
  online_event_url: "",
  promo_video_url: "",
  organizer_name: "",
  contact_email: "",
  contact_phone: "",
};

export function EventForm() {
  const { eventId } = useParams();
  const isEdit = Boolean(eventId);
  const org = useOutletContext();
  const navigate = useNavigate();
  const errorRef = useRef(null);

  const [values, setValues] = useState(() => ({
    ...emptyForm,
    organizer_name: org?.name || "",
    contact_email: org?.email || "",
    contact_phone: org?.phone || "",
  }));
  const [hasExistingBanner, setHasExistingBanner] = useState(false);
  const [hasExistingLogo, setHasExistingLogo] = useState(false);
  const [existingGallery, setExistingGallery] = useState([]);
  const [removedGallery, setRemovedGallery] = useState([]);
  const [galleryFiles, setGalleryFiles] = useState([]);
  const [galleryPreviews, setGalleryPreviews] = useState([]);
  const [removeBanner, setRemoveBanner] = useState(false);
  const [removeLogo, setRemoveLogo] = useState(false);
  const [bannerFile, setBannerFile] = useState(null);
  const [logoFile, setLogoFile] = useState(null);
  const [bannerPreview, setBannerPreview] = useState("");
  const [logoPreview, setLogoPreview] = useState("");
  const [loading, setLoading] = useState(isEdit);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!bannerFile) {
      setBannerPreview("");
      return;
    }
    const url = URL.createObjectURL(bannerFile);
    setBannerPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [bannerFile]);

  useEffect(() => {
    if (!logoFile) {
      setLogoPreview("");
      return;
    }
    const url = URL.createObjectURL(logoFile);
    setLogoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [logoFile]);

  useEffect(() => {
    if (galleryFiles.length === 0) {
      setGalleryPreviews([]);
      return;
    }
    const urls = galleryFiles.map((f) => ({ name: f.name, url: URL.createObjectURL(f) }));
    setGalleryPreviews(urls);
    return () => urls.forEach((item) => URL.revokeObjectURL(item.url));
  }, [galleryFiles]);

  useEffect(() => {
    if (!isEdit) return;
    let active = true;
    setLoading(true);
    setError("");
    api
      .get(`/events/${eventId}`)
      .then(({ data }) => {
        if (!active) return;
        setValues({
          name: data.name,
          category: data.category,
          description: data.description,
          event_date: data.event_date,
          start_time: formatTime(data.start_time),
          end_time: formatTime(data.end_time),
          event_type: data.event_type,
          venue: data.venue || "",
          online_event_url: data.online_event_url || "",
          promo_video_url: data.promo_video_url || "",
          organizer_name: data.organizer_name,
          contact_email: data.contact_email,
          contact_phone: data.contact_phone,
        });
        setHasExistingBanner(Boolean(data.has_banner));
        setHasExistingLogo(Boolean(data.has_logo));
        setExistingGallery(data.gallery_images || []);
        setRemovedGallery([]);
      })
      .catch((err) => {
        if (active) setError(errorMessage(err, "Unable to load this event."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [eventId, isEdit]);

  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  useEffect(() => {
    if (!dirty) return;
    function onBeforeUnload(e) {
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  function updateField(field) {
    return (e) => {
      setDirty(true);
      setValues((prev) => ({ ...prev, [field]: e.target.value }));
    };
  }

  function handleFile(setter, label, removeSetter) {
    return (e) => {
      const selected = e.target.files[0];
      const problem = selected ? imageError(selected, label) : "";
      e.target.setCustomValidity(problem);
      setError(problem);
      setter(problem ? null : selected || null);
      if (selected && !problem) {
        removeSetter(false);
        setDirty(true);
      }
    };
  }

  async function submit(e) {
    e.preventDefault();
    if (!values.name.trim() || !values.category.trim() || !values.description.trim()) {
      setError("Event name, category, and description are required.");
      return;
    }
    if (values.end_time <= values.start_time) {
      setError("End time must be after start time.");
      return;
    }
    if (values.event_type === "offline" && !values.venue.trim()) {
      setError("Venue is required for offline events.");
      return;
    }
    if (values.event_type === "online") {
      const urlText = values.online_event_url.trim();
      if (!/^https?:\/\/\S+$/i.test(urlText)) {
        setError("Enter a valid online event URL starting with http:// or https://.");
        return;
      }
    }
    if (values.promo_video_url.trim() && !/^https?:\/\/\S+$/i.test(values.promo_video_url.trim())) {
      setError("Enter a valid promotional video URL starting with http:// or https://.");
      return;
    }
    if (!values.organizer_name.trim()) {
      setError("Organizer name is required.");
      return;
    }
    const phone = values.contact_phone.trim();
    const digits = phone.replace(/\D/g, "").length;
    if (!/^\+?[0-9() .-]+$/.test(phone) || digits < 7 || digits > 15) {
      setError("Enter a phone number with 7 to 15 digits.");
      return;
    }

    const body = new FormData();
    Object.entries(values).forEach(([key, val]) => body.append(key, val.trim()));
    if (isEdit) {
      body.append("remove_banner", removeBanner ? "true" : "false");
      body.append("remove_logo", removeLogo ? "true" : "false");
      removedGallery.forEach((fn) => body.append("remove_gallery_images", fn));
    }
    if (bannerFile) body.append("banner", bannerFile);
    if (logoFile) body.append("logo", logoFile);
    galleryFiles.forEach((file) => body.append("gallery_images", file));

    setBusy(true);
    setError("");
    try {
      if (isEdit) {
        await api.put(`/events/${eventId}`, body);
        setDirty(false);
        navigate(`/events/${eventId}`, { replace: true });
      } else {
        await api.post("/events", body);
        setDirty(false);
        navigate("/events", {
          replace: true,
          state: { notice: "Event saved as draft." },
        });
      }
    } catch (err) {
      setError(errorMessage(err, "Unable to save event. Please check your inputs."));
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <Card className="p-6">
        <Loading>Loading event details…</Loading>
      </Card>
    );
  }

  return (
    <>
      <PageHeading
        label="Event setup"
        title={isEdit ? "Edit event" : "Create event"}
        action={
          <Link to="/events" className="btn btn-secondary">
            Back to events
          </Link>
        }
      >
        Complete Step 1 (Event Details). After saving as draft, Steps 2–5 (Landing Page, Registration Form, Tickets, Publish) unlock for your event.
      </PageHeading>

      <WorkflowSteps activeStep={1} eventId={eventId} dirty={dirty} />

      <Card className="p-5 sm:p-8">
        <form className="grid gap-6" onSubmit={submit}>
          <section className="grid gap-4">
            <h2 className="text-base font-semibold text-ink">Basic Information</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Event name"
                name="name"
                required
                maxLength={160}
                value={values.name}
                onChange={updateField("name")}
                placeholder="e.g. Annual Tech Summit 2026"
              />
              <div>
                <Input
                  label="Category"
                  name="category"
                  list="event-categories"
                  required
                  maxLength={80}
                  value={values.category}
                  onChange={updateField("category")}
                  placeholder="Conference, Workshop, Meetup..."
                />
                <datalist id="event-categories">
                  {CATEGORIES.map((item) => (
                    <option key={item} value={item} />
                  ))}
                </datalist>
              </div>
            </div>
            <Textarea
              label="Description"
              name="description"
              required
              maxLength={4000}
              rows={4}
              value={values.description}
              onChange={updateField("description")}
              placeholder="Describe what attendees can expect at this event."
            />
          </section>

          <section className="grid gap-4 border-t border-border pt-5">
            <h2 className="text-base font-semibold text-ink">Date and Time</h2>
            <div className="grid gap-4 sm:grid-cols-3">
              <Input
                label="Event date"
                name="event_date"
                type="date"
                required
                value={values.event_date}
                onChange={updateField("event_date")}
              />
              <Input
                label="Start time"
                name="start_time"
                type="time"
                required
                value={values.start_time}
                onChange={updateField("start_time")}
              />
              <Input
                label="End time"
                name="end_time"
                type="time"
                required
                value={values.end_time}
                onChange={updateField("end_time")}
              />
            </div>
          </section>

          <section className="grid gap-4 border-t border-border pt-5">
            <h2 className="text-base font-semibold text-ink">Location</h2>
            <div className="grid gap-4 sm:grid-cols-[0.45fr_1fr]">
              <div>
                <label htmlFor="event-type" className="mb-1.5 block text-sm font-medium">
                  Event type
                </label>
                <select
                  id="event-type"
                  name="event_type"
                  className="control"
                  value={values.event_type}
                  onChange={updateField("event_type")}
                >
                  <option value="offline">Offline (In-person)</option>
                  <option value="online">Online</option>
                </select>
              </div>
              {values.event_type === "offline" ? (
                <Input
                  label="Venue"
                  name="venue"
                  required
                  maxLength={255}
                  value={values.venue}
                  onChange={updateField("venue")}
                  placeholder="Auditorium, Street, City"
                />
              ) : (
                <Input
                  label="Online event URL"
                  name="online_event_url"
                  type="url"
                  required
                  maxLength={500}
                  value={values.online_event_url}
                  onChange={updateField("online_event_url")}
                  placeholder="https://meet.example.com/room"
                />
              )}
            </div>
          </section>

          <section className="grid gap-4 border-t border-border pt-5">
            <h2 className="text-base font-semibold text-ink">Organizer Information</h2>
            <div className="grid gap-4 sm:grid-cols-3">
              <Input
                label="Organizer name"
                name="organizer_name"
                required
                maxLength={120}
                value={values.organizer_name}
                onChange={updateField("organizer_name")}
              />
              <Input
                label="Contact email"
                name="contact_email"
                type="email"
                required
                maxLength={254}
                value={values.contact_email}
                onChange={updateField("contact_email")}
              />
              <Input
                label="Contact phone"
                name="contact_phone"
                type="tel"
                required
                maxLength={32}
                value={values.contact_phone}
                onChange={updateField("contact_phone")}
              />
            </div>
          </section>

          <section className="grid gap-4 border-t border-border pt-5">
            <h2 className="text-base font-semibold text-ink">Media</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <ImagePicker
                id="event-banner"
                label="Event banner"
                help="PNG or JPEG up to 2 MiB (recommended 16:9)."
                preview={bannerPreview}
                fileName={bannerFile?.name}
                existingUrl={hasExistingBanner ? `/api/events/${eventId}/banner` : ""}
                removed={removeBanner}
                onSelect={handleFile(setBannerFile, "banner", setRemoveBanner)}
                onToggleRemove={setRemoveBanner}
              />
              <ImagePicker
                id="event-logo"
                label="Event logo"
                help="PNG or JPEG up to 2 MiB."
                preview={logoPreview}
                fileName={logoFile?.name}
                existingUrl={hasExistingLogo ? `/api/events/${eventId}/logo` : ""}
                removed={removeLogo}
                onSelect={handleFile(setLogoFile, "logo", setRemoveLogo)}
                onToggleRemove={setRemoveLogo}
              />
            </div>

            <div className="grid gap-4 border-t border-border pt-4">
              <Input
                label="Promotional video URL (optional)"
                name="promo_video_url"
                type="url"
                maxLength={500}
                value={values.promo_video_url}
                onChange={updateField("promo_video_url")}
                placeholder="https://www.youtube.com/watch?v=..."
              />

              <div>
                <label htmlFor="event-gallery" className="mb-1.5 block text-sm font-medium">
                  Additional event images (optional, up to 6)
                </label>
                <input
                  id="event-gallery"
                  type="file"
                  multiple
                  accept="image/png,image/jpeg"
                  className="control"
                  onChange={(e) => {
                    const selected = Array.from(e.target.files || []);
                    for (const file of selected) {
                      const problem = imageError(file, "gallery image");
                      if (problem) {
                        setError(problem);
                        return;
                      }
                    }
                    const remainingSlots = 6 - existingGallery.filter((fn) => !removedGallery.includes(fn)).length;
                    if (galleryFiles.length + selected.length > remainingSlots) {
                      setError("Upload up to 6 additional event images.");
                      return;
                    }
                    setError("");
                    setGalleryFiles((prev) => [...prev, ...selected]);
                    e.target.value = "";
                  }}
                />

                {(existingGallery.filter((fn) => !removedGallery.includes(fn)).length > 0 ||
                  galleryPreviews.length > 0) && (
                  <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {existingGallery
                      .filter((fn) => !removedGallery.includes(fn))
                      .map((fn) => (
                        <div key={fn} className="rounded-lg border border-border bg-canvas p-2">
                          <img
                            src={`/api/events/${eventId}/gallery/${fn}`}
                            alt="Saved gallery"
                            className="h-24 w-full rounded object-cover"
                          />
                          <Button
                            className="mt-2 w-full"
                            onClick={() => setRemovedGallery((prev) => [...prev, fn])}
                          >
                            Remove
                          </Button>
                        </div>
                      ))}
                    {galleryPreviews.map((item, idx) => (
                      <div key={`${item.name}-${idx}`} className="rounded-lg border border-border bg-canvas p-2">
                        <img
                          src={item.url}
                          alt={item.name}
                          className="h-24 w-full rounded object-cover"
                        />
                        <Button
                          className="mt-2 w-full"
                          onClick={() =>
                            setGalleryFiles((prev) => prev.filter((_, i) => i !== idx))
                          }
                        >
                          Remove
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>

          {error && (
            <div ref={errorRef} tabIndex="-1">
              <ErrorMessage>{error}</ErrorMessage>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
            <Button type="submit" variant="primary" className="min-h-11" disabled={busy}>
              {busy ? (
                <Loading>{isEdit ? "Saving changes…" : "Saving draft…"}</Loading>
              ) : isEdit ? (
                "Save changes"
              ) : (
                "Save as Draft"
              )}
            </Button>
            <Link to={isEdit ? `/events/${eventId}` : "/events"} className="btn btn-secondary min-h-11">
              Cancel
            </Link>
          </div>
        </form>
        {isEdit && (
          <EventStepFooter
            eventId={eventId}
            nextTo={`/events/${eventId}/landing-page`}
            nextLabel="Next: Landing Page"
            dirty={dirty}
          />
        )}
      </Card>
    </>
  );
}
