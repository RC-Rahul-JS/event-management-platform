import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Button } from "./components/Button";
import { Icon } from "./components/Icon";
import { Card, ErrorMessage, Loading, PageHeading } from "./components/UI";
import { EventStepFooter, WorkflowSteps } from "./EventPages";
import { api } from "./lib/api";

function errorMessage(err, fallback) {
  return err.response?.data?.error?.message || fallback;
}

export function PublishPage() {
  const { eventId } = useParams();
  const [statusData, setStatusData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api
      .get(`/events/${eventId}/publish-status`)
      .then(({ data }) => {
        if (active) setStatusData(data);
      })
      .catch((err) => {
        if (active) setError(errorMessage(err, "Unable to load publishing status."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [eventId]);

  async function runAction(endpoint, successMessage) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { data } = await api.post(`/events/${eventId}/${endpoint}`);
      setStatusData(data);
      setNotice(successMessage);
    } catch (err) {
      setError(errorMessage(err, "Unable to update event publication status."));
    } finally {
      setBusy(false);
    }
  }

  async function copyPublicUrl() {
    if (!statusData?.public_path) return;
    const url = `${window.location.origin}${statusData.public_path}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setNotice(`Copy public link: ${url}`);
    }
  }

  if (loading) {
    return (
      <Card className="p-6">
        <Loading>Checking publishing readiness…</Loading>
      </Card>
    );
  }

  if (!statusData?.event) {
    return (
      <Card className="p-6">
        <ErrorMessage>{error || "Event not found."}</ErrorMessage>
        <Link to="/events" className="btn btn-secondary">
          Back to events
        </Link>
      </Card>
    );
  }

  const { event, readiness = [], can_publish, public_path, availability } = statusData;
  const fullUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}${public_path}`
      : public_path;
  const isTakenDown = event.status === "taken_down" || Boolean(event.moderated_by_admin);
  const isPublished = event.status === "published" && !isTakenDown;

  return (
    <>
      <PageHeading
        label={event.name}
        title="Publish Event"
        action={
          <div className="flex flex-wrap gap-2">
            <Link to={`/events/${eventId}/manage`} className="btn btn-secondary">
              Manage &amp; Participants
            </Link>
            <Link to={`/events/${eventId}/preview`} className="btn btn-secondary">
              <Icon name="eye" size={15} />
              Preview Event
            </Link>
            {isTakenDown ? null : isPublished ? (
              <Link to={public_path} className="btn btn-primary">
                <Icon name="globe" size={15} />
                Open Public Page
              </Link>
            ) : (
              <Button
                variant="primary"
                disabled={busy || !can_publish}
                onClick={() =>
                  runAction("publish", "Event is now published and accessible publicly.")
                }
              >
                {busy ? "Publishing…" : "Publish Event"}
              </Button>
            )}
          </div>
        }
      >
        Review setup readiness, copy the shareable event URL, and manage publication or registration status.
      </PageHeading>

      <WorkflowSteps activeStep={5} eventId={eventId} />

      {notice && (
        <p
          role="status"
          className="mb-4 rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-medium text-teal-900"
        >
          {notice}
        </p>
      )}
      <ErrorMessage>{error}</ErrorMessage>

      <div className="grid items-start gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        <Card className="p-5 sm:p-6">
          <div className="mb-4 border-b border-border pb-3">
            <h2 className="text-base font-semibold text-ink">
              Setup Readiness Checklist
            </h2>
            <p className="text-xs text-muted">
              Every requirement is verified directly against your saved event data.
            </p>
          </div>

          <ul className="space-y-3">
            {readiness.map((item) => (
              <li
                key={item.key}
                className={
                  "flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 " +
                  (item.ready
                    ? "border-teal-200 bg-teal-50/40"
                    : "border-amber-300 bg-amber-50/50")
                }
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={
                        "rounded-full px-2 py-0.5 text-[11px] font-semibold " +
                        (item.ready
                          ? "bg-teal-100 text-teal-900"
                          : "bg-amber-100 text-amber-900")
                      }
                    >
                      {item.ready ? "Ready" : "Missing"}
                    </span>
                    <p className="text-sm font-semibold text-ink">{item.label}</p>
                  </div>
                  <p className="mt-1 text-xs text-muted">{item.message}</p>
                </div>
                <Link to={item.link} className="btn btn-secondary">
                  {item.ready ? "Review" : "Fix step"}
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="p-5 sm:p-6">
          <div className="mb-4 border-b border-border pb-3">
            <h2 className="text-base font-semibold text-ink">
              Publication &amp; Registration Status
            </h2>
            <p className="text-xs text-muted">
              Publish to make the event visible at its public URL, or close registrations while keeping the page live.
            </p>
          </div>

          <dl className="space-y-4 text-sm">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted">Publication status</dt>
              <dd>
                <span
                  className={
                    "rounded-full px-3 py-1 text-xs font-semibold capitalize " +
                    (isPublished
                      ? "bg-teal-50 text-primary"
                      : "border border-border bg-canvas text-ink")
                  }
                >
                  {event.status}
                </span>
              </dd>
            </div>

            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted">Registrations</dt>
              <dd className="text-right text-xs font-semibold text-ink">
                {availability?.message || "Checking status"}
              </dd>
            </div>

            <div className="rounded-xl border border-border bg-canvas p-3.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                Public event URL
              </p>
              <p className="mt-1 break-all font-mono text-xs text-ink">
                {fullUrl}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {!isTakenDown && (
                  <Button onClick={copyPublicUrl}>
                    {copied ? "Copied URL" : "Copy URL"}
                  </Button>
                )}
                {isPublished ? (
                  <Link to={public_path} className="btn btn-secondary">
                    Open Public Page
                  </Link>
                ) : (
                  <span className="self-center text-xs text-muted">
                    {isTakenDown
                      ? "Public URL disabled by platform moderation"
                      : "Publish to activate public link"}
                  </span>
                )}
              </div>
            </div>
          </dl>

          <div className="mt-5 flex flex-wrap gap-2 border-t border-border pt-4">
            {isTakenDown ? (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
                This event has been taken down by a platform administrator and cannot be published until restored.
              </p>
            ) : event.status === "cancelled" ? (
              <p className="text-xs font-medium text-amber-900">
                This event is cancelled. Existing participant records stay accessible in Event Management.
              </p>
            ) : !isPublished ? (
              <Button
                variant="primary"
                disabled={busy || !can_publish}
                onClick={() =>
                  runAction("publish", "Event is now published and accessible publicly.")
                }
              >
                Publish Event
              </Button>
            ) : (
              <>
                {event.registration_closed ? (
                  <Button
                    variant="primary"
                    disabled={busy}
                    onClick={() =>
                      runAction(
                        "registration-open",
                        "Registrations have been reopened.",
                      )
                    }
                  >
                    Reopen Registrations
                  </Button>
                ) : (
                  <Button
                    disabled={busy}
                    onClick={() =>
                      runAction(
                        "registration-close",
                        "Registrations closed while keeping your public page visible.",
                      )
                    }
                  >
                    Close Registrations
                  </Button>
                )}
                <Button
                  disabled={busy}
                  onClick={() =>
                    runAction(
                      "unpublish",
                      "Event returned to draft and removed from public view.",
                    )
                  }
                >
                  Unpublish Event
                </Button>
              </>
            )}
          </div>
        </Card>
      </div>

      <EventStepFooter
        eventId={eventId}
        prevTo={`/events/${eventId}/tickets`}
        prevLabel="Previous: Tickets"
      />
    </>
  );
}
