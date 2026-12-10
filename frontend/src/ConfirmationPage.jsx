import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { Brand, Icon } from "./components/Icon";
import { Card, ErrorMessage, Loading } from "./components/UI";
import { api } from "./lib/api";

function formatTime(value) {
  return value ? String(value).slice(0, 5) : "";
}

function EmailBadge({ status, error }) {
  if (status === "sent") {
    return (
      <span className="inline-flex items-center rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-primary">
        Confirmation email sent
      </span>
    );
  }
  if (status === "not_configured") {
    return (
      <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-900">
        Email delivery not configured on server
      </span>
    );
  }
  return (
    <span
      title={error || ""}
      className="inline-flex items-center rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-900"
    >
      Email delivery failed (registration saved)
    </span>
  );
}

export function ConfirmationPage() {
  const { receiptToken } = useParams();
  const location = useLocation();
  const [receipt, setReceipt] = useState(location.state?.receipt || null);
  const [loading, setLoading] = useState(!location.state?.receipt);
  const [error, setError] = useState("");

  useEffect(() => {
    if (receipt?.receipt_token === receiptToken) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError("");
    api
      .get(`/public/registrations/${encodeURIComponent(receiptToken)}`)
      .then(({ data }) => {
        if (active) setReceipt(data);
      })
      .catch((err) => {
        if (active) {
          setError(
            err.response?.data?.error?.message ||
              "Registration receipt could not be found.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [receiptToken, receipt]);

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl p-8">
        <Card className="p-6">
          <Loading>Loading your registration confirmation…</Loading>
        </Card>
      </div>
    );
  }

  if (error || !receipt) {
    return (
      <div className="min-h-screen bg-canvas px-4 py-12">
        <div className="mx-auto max-w-lg">
          <div className="mb-6">
            <Brand />
          </div>
          <Card className="p-6">
            <ErrorMessage>{error || "Confirmation unavailable."}</ErrorMessage>
            <Link to="/" className="btn btn-secondary">
              Return to EventFlow
            </Link>
          </Card>
        </div>
      </div>
    );
  }

  const ev = receipt.event;
  const locationText =
    ev.event_type === "online"
      ? ev.online_event_url || "Online Event"
      : ev.venue || "Venue announced";

  return (
    <div className="min-h-screen bg-canvas px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 flex items-center justify-between gap-4">
          <Brand />
          <Link to={receipt.public_event_path} className="btn btn-secondary">
            Back to Event
          </Link>
        </div>

        <Card className="overflow-hidden">
          <div className="bg-[#0B172A] px-6 py-6 text-white">
            <div className="flex flex-wrap items-center gap-3">
              <span
                aria-hidden="true"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-teal-500 text-white"
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M20 6 9 17l-5-5" />
                </svg>
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-teal-300">
                  Registration Successful
                </p>
                <h1 className="mt-0.5 text-xl font-bold sm:text-2xl">
                  {ev.name}
                </h1>
              </div>
            </div>
          </div>

          <div className="space-y-5 p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-canvas p-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                  Registration Reference
                </p>
                <p className="mt-1 font-mono text-lg font-bold text-ink">
                  {receipt.registration_id}
                </p>
              </div>
              <EmailBadge
                status={receipt.email_status}
                error={receipt.email_error}
              />
            </div>

            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              {receipt.participant_name && (
                <div>
                  <dt className="text-xs text-muted">Participant</dt>
                  <dd className="mt-1 font-semibold text-ink">
                    {receipt.participant_name}
                  </dd>
                </div>
              )}
              <div>
                <dt className="text-xs text-muted">Ticket Category</dt>
                <dd className="mt-1 font-semibold text-ink">
                  {receipt.ticket_category_name} (Free)
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Date &amp; Time</dt>
                <dd className="mt-1 font-medium text-ink">
                  {ev.event_date} · {formatTime(ev.start_time)}–
                  {formatTime(ev.end_time)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">
                  {ev.event_type === "online" ? "Online Event Access" : "Venue"}
                </dt>
                <dd className="mt-1 break-words font-medium text-ink">
                  {locationText}
                </dd>
              </div>
            </dl>

            {receipt.email_error && receipt.email_status !== "sent" && (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                {receipt.email_error} Your seat is still confirmed—keep your registration reference or download your PDF ticket below.
              </p>
            )}

            <div className="flex flex-wrap items-center gap-3 border-t border-border pt-5">
              <a
                href={receipt.ticket_download_url}
                download
                className="btn btn-primary"
              >
                <Icon name="arrow" size={15} />
                Download Ticket (PDF)
              </a>
              <Link to={receipt.public_event_path} className="btn btn-secondary">
                Back to Event
              </Link>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
