import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Button } from "./components/Button";
import { Icon } from "./components/Icon";
import { Card, EmptyState, ErrorMessage, Loading, PageHeading } from "./components/UI";
import { api } from "./lib/api";

function errorMessage(err, fallback) {
  return err.response?.data?.error?.message || fallback;
}

function formatDateTime(value) {
  if (!value) return "—";
  const text = String(value).replace("T", " ");
  return text.slice(0, 16);
}

function formatAnswerValue(value) {
  if (Array.isArray(value)) {
    return value.length > 0 ? value.join(", ") : "—";
  }
  const text = value == null ? "" : String(value).trim();
  return text || "—";
}

function RegistrationsOverTimeChart({ points = [] }) {
  if (points.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-canvas p-6 text-center">
        <p className="text-sm font-medium text-ink">No registrations yet</p>
        <p className="mt-1 text-xs text-muted">
          Daily registration counts will populate here once participants register.
        </p>
      </div>
    );
  }

  const width = 620;
  const height = 220;
  const padLeft = 36;
  const padRight = 18;
  const padTop = 24;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const maxCount = Math.max(1, ...points.map((p) => p.count));
  // A single registration needs two ticks (0 and 1), not a rounded midpoint.
  const ticks = maxCount > 1 ? [0, Math.floor(maxCount / 2), maxCount] : [0, 1];
  const stepX = plotW / points.length;
  const barW = Math.min(34, Math.max(10, stepX * 0.56));

  const linePoints = points
    .map((p, idx) => {
      const cx = padLeft + idx * stepX + stepX / 2;
      const cy = padTop + plotH - (p.count / maxCount) * plotH;
      return `${cx},${cy}`;
    })
    .join(" ");

  const labelStep = Math.max(1, Math.ceil(points.length / 7));

  return (
    <div className="w-full overflow-x-auto">
      <svg
        role="img"
        aria-label="Registrations over time chart"
        viewBox={`0 0 ${width} ${height}`}
        className="h-56 w-full min-w-[340px]"
      >
        {ticks.map((tickVal) => {
          const y = padTop + plotH - (tickVal / maxCount) * plotH;
          return (
            <g key={tickVal}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="#E2E8F0"
                strokeDasharray={tickVal === 0 ? undefined : "3 3"}
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                fontSize="10"
                fill="#64748B"
              >
                {tickVal}
              </text>
            </g>
          );
        })}

        {points.map((pt, idx) => {
          const cx = padLeft + idx * stepX + stepX / 2;
          const barH = (pt.count / maxCount) * plotH;
          const y = padTop + plotH - barH;
          const showLabel =
            idx % labelStep === 0 || idx === points.length - 1;
          return (
            <g key={pt.date}>
              <rect
                x={cx - barW / 2}
                y={y}
                width={barW}
                height={Math.max(2, barH)}
                rx="4"
                fill={pt.count > 0 ? "#0D9488" : "#CBD5E1"}
                opacity={pt.count > 0 ? "0.28" : "0.6"}
              />
              {pt.count > 0 && (
                <text
                  x={cx}
                  y={Math.max(12, y - 6)}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="600"
                  fill="#0F172A"
                >
                  {pt.count}
                </text>
              )}
              {showLabel && (
                <text
                  x={cx}
                  y={height - 10}
                  textAnchor="middle"
                  fontSize="10"
                  fill="#64748B"
                >
                  {pt.date.slice(5)}
                </text>
              )}
            </g>
          );
        })}

        <polyline
          fill="none"
          stroke="#0F766E"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={linePoints}
        />

        {points.map((pt, idx) => {
          const cx = padLeft + idx * stepX + stepX / 2;
          const cy = padTop + plotH - (pt.count / maxCount) * plotH;
          return (
            <circle
              key={`dot-${pt.date}`}
              cx={cx}
              cy={cy}
              r="3.5"
              fill="#FFFFFF"
              stroke="#0F766E"
              strokeWidth="2"
            />
          );
        })}
      </svg>
    </div>
  );
}

function ConfirmActionModal({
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
      aria-labelledby="confirm-action-title"
      onClick={() => {
        if (!busy) onCancel();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl border border-border bg-white p-6 shadow-xl"
      >
        <h2 id="confirm-action-title" className="text-lg font-semibold text-ink">
          {title}
        </h2>
        <p className="mt-2 text-sm leading-6 text-muted">{body}</p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button disabled={busy} onClick={onCancel}>
            Keep event
          </Button>
          <Button variant="primary" disabled={busy} onClick={onConfirm}>
            {busy ? busyLabel : confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

function ParticipantModal({ eventId, detail, loading, error, onClose }) {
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
      aria-labelledby="participant-detail-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-xl border border-border bg-white p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
          <div>
            <p className="eyebrow text-primary">Participant Registration</p>
            <h2
              id="participant-detail-title"
              className="mt-0.5 text-lg font-semibold text-ink"
            >
              {detail?.participant_name ||
                detail?.registration_id ||
                "Registration details"}
            </h2>
          </div>
          <Button onClick={onClose} aria-label="Close details">
            Back to Participants
          </Button>
        </div>

        {loading ? (
          <div className="py-6">
            <Loading>Loading participant registration…</Loading>
          </div>
        ) : error ? (
          <div className="py-4">
            <ErrorMessage>{error}</ErrorMessage>
          </div>
        ) : detail ? (
          <div className="mt-4 space-y-5 text-sm">
            <dl className="grid gap-3 rounded-xl border border-border bg-canvas p-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted">Reference</dt>
                <dd className="mt-0.5 font-mono font-semibold text-ink">
                  {detail.registration_id}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Ticket Category</dt>
                <dd className="mt-0.5 font-semibold text-ink">
                  {detail.ticket_category_name} (Free)
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Registered At</dt>
                <dd className="mt-0.5 font-medium text-ink">
                  {formatDateTime(detail.created_at)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Confirmation Email</dt>
                <dd className="mt-0.5 capitalize font-medium text-ink">
                  {detail.email_status.replaceAll("_", " ")}
                </dd>
              </div>
              {detail.participant_name && (
                <div>
                  <dt className="text-xs text-muted">Name</dt>
                  <dd className="mt-0.5 font-medium text-ink">
                    {detail.participant_name}
                  </dd>
                </div>
              )}
              {detail.participant_email && (
                <div>
                  <dt className="text-xs text-muted">Email</dt>
                  <dd className="mt-0.5 break-all font-medium text-ink">
                    {detail.participant_email}
                  </dd>
                </div>
              )}
              {detail.participant_phone && (
                <div>
                  <dt className="text-xs text-muted">Phone</dt>
                  <dd className="mt-0.5 font-medium text-ink">
                    {detail.participant_phone}
                  </dd>
                </div>
              )}
            </dl>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                Submitted Registration Form Answers
              </h3>
              {detail.submitted_fields?.length > 0 ? (
                <dl className="mt-2 divide-y divide-border rounded-xl border border-border bg-white">
                  {detail.submitted_fields.map((field) => (
                    <div
                      key={field.id}
                      className="flex flex-wrap items-start justify-between gap-2 px-4 py-2.5"
                    >
                      <dt className="text-xs font-medium text-muted">
                        {field.label}
                      </dt>
                      <dd className="max-w-sm whitespace-pre-line text-right text-sm font-medium text-ink">
                        {field.type === "file" &&
                        field.value &&
                        typeof field.value === "object" &&
                        field.value.storage_name ? (
                          <div className="inline-flex flex-wrap items-center justify-end gap-2">
                            <span className="truncate text-xs text-muted">
                              {field.value.original_name || "Uploaded file"}
                            </span>
                            <a
                              href={`/api/events/${eventId}/participants/${detail.id}/files/${field.id}`}
                              download={field.value.original_name || undefined}
                              className="inline-flex items-center rounded-md border border-border bg-white px-2.5 py-1 text-xs font-semibold text-primary hover:bg-slate-50"
                            >
                              Download file
                            </a>
                          </div>
                        ) : Array.isArray(field.value) ? (
                          field.value.length > 0 ? (
                            <span className="inline-flex flex-wrap justify-end gap-1.5">
                              {field.value.map((opt) => (
                                <span
                                  key={opt}
                                  className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-primary"
                                >
                                  {opt}
                                </span>
                              ))}
                            </span>
                          ) : (
                            "—"
                          )
                        ) : (
                          formatAnswerValue(field.value)
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="mt-2 text-xs text-muted">
                  No additional form responses stored.
                </p>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function EventManagementPage() {
  const { eventId } = useParams();
  const navigate = useNavigate();

  const [stats, setStats] = useState(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [participantsData, setParticipantsData] = useState({
    total_count: 0,
    filtered_count: 0,
    participants: [],
  });
  const [listLoading, setListLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [regDate, setRegDate] = useState("");

  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [selectedDetail, setSelectedDetail] = useState(null);

  const [actionBusy, setActionBusy] = useState(false);
  const [confirmMode, setConfirmMode] = useState(null); // 'cancel' | 'delete'
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const loadStats = useCallback(async () => {
    const { data } = await api.get(`/events/${eventId}/statistics`);
    setStats(data);
  }, [eventId]);

  useEffect(() => {
    let active = true;
    setStatsLoading(true);
    setError("");
    api
      .get(`/events/${eventId}/statistics`)
      .then(({ data }) => {
        if (active) setStats(data);
      })
      .catch((err) => {
        if (active) setError(errorMessage(err, "Unable to load event management data."));
      })
      .finally(() => {
        if (active) setStatsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [eventId]);

  useEffect(() => {
    let active = true;
    setListLoading(true);
    const params = {};
    if (search.trim()) params.search = search.trim();
    if (categoryId) params.category_id = categoryId;
    if (regDate) params.reg_date = regDate;
    api
      .get(`/events/${eventId}/participants`, { params })
      .then(({ data }) => {
        if (active) setParticipantsData(data);
      })
      .catch((err) => {
        if (active) {
          setError(errorMessage(err, "Unable to load participant list."));
        }
      })
      .finally(() => {
        if (active) setListLoading(false);
      });
    return () => {
      active = false;
    };
  }, [eventId, search, categoryId, regDate]);

  async function openParticipantDetail(participantId) {
    setDetailOpen(true);
    setDetailLoading(true);
    setDetailError("");
    setSelectedDetail(null);
    try {
      const { data } = await api.get(
        `/events/${eventId}/participants/${participantId}`,
      );
      setSelectedDetail(data);
    } catch (err) {
      setDetailError(
        errorMessage(err, "Unable to load participant registration details."),
      );
    } finally {
      setDetailLoading(false);
    }
  }

  async function runStatusAction(endpoint, successMessage) {
    setActionBusy(true);
    setError("");
    setNotice("");
    try {
      await api.post(`/events/${eventId}/${endpoint}`);
      await loadStats();
      setNotice(successMessage);
    } catch (err) {
      setError(errorMessage(err, "Unable to update event status."));
    } finally {
      setActionBusy(false);
      setConfirmMode(null);
    }
  }

  async function confirmDeleteEvent() {
    setActionBusy(true);
    setError("");
    try {
      await api.delete(`/events/${eventId}`);
      navigate("/events", {
        replace: true,
        state: { notice: "Event deleted." },
      });
    } catch (err) {
      setError(errorMessage(err, "Unable to delete this event."));
      setActionBusy(false);
      setConfirmMode(null);
    }
  }

  if (statsLoading) {
    return (
      <Card className="p-6">
        <Loading>Loading event management dashboard…</Loading>
      </Card>
    );
  }

  if (!stats?.event) {
    return (
      <Card className="p-6">
        <ErrorMessage>{error || "Event not found."}</ErrorMessage>
        <Link to="/events" className="btn btn-secondary">
          Back to events
        </Link>
      </Card>
    );
  }

  const {
    event,
    total_registrations,
    max_registrations,
    event_remaining,
    categories = [],
    registrations_over_time = [],
    recent_registrations = [],
    public_path,
  } = stats;

  const exportParams = new URLSearchParams();
  if (search.trim()) exportParams.set("search", search.trim());
  if (categoryId) exportParams.set("category_id", categoryId);
  if (regDate) exportParams.set("reg_date", regDate);
  const exportQuery = exportParams.toString();
  const exportUrl = `/api/events/${eventId}/participants/export${exportQuery ? `?${exportQuery}` : ""}`;
  const hasActiveFilters = Boolean(search.trim() || categoryId || regDate);
  const isTakenDown = event.status === "taken_down" || Boolean(event.moderated_by_admin);

  return (
    <>
      <PageHeading
        label={`Event Management · ${event.status.replaceAll("_", " ")}`}
        title={event.name}
        action={
          <div className="flex flex-wrap gap-2">
            <Link to="/events" className="btn btn-secondary">
              Back to Events
            </Link>
            {event.status === "published" && !isTakenDown ? (
              <Link to={public_path} className="btn btn-secondary">
                <Icon name="globe" size={15} />
                View Public Event
              </Link>
            ) : !isTakenDown ? (
              <Link to={`/events/${eventId}/preview`} className="btn btn-secondary">
                <Icon name="eye" size={15} />
                Preview Draft
              </Link>
            ) : null}
            <a href={exportUrl} download className="btn btn-primary">
              Export CSV
            </a>
          </div>
        }
      >
        Track event seats, review registrations over time, manage participants, and control event status.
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

      {/* Statistics Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Total registrations
          </p>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-ink">
            {total_registrations}
          </p>
          <p className="mt-1 text-xs text-muted">Confirmed attendee signups</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Maximum capacity
          </p>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-ink">
            {max_registrations != null ? max_registrations : "Unlimited"}
          </p>
          <p className="mt-1 text-xs text-muted">Overall event seat limit</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Remaining seats
          </p>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-primary">
            {event_remaining != null ? event_remaining : "Open"}
          </p>
          <p className="mt-1 text-xs text-muted">
            {stats.availability?.message || "Event availability"}
          </p>
        </Card>
      </div>

      {/* Chart + Ticket Category Breakdown */}
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1.35fr_0.95fr]">
        <Card className="p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <div>
              <h2 className="text-base font-semibold text-ink">
                Registrations Over Time
              </h2>
              <p className="text-xs text-muted">
                Confirmed registrations by day.
              </p>
            </div>
          </div>
          <RegistrationsOverTimeChart points={registrations_over_time} />
        </Card>

        <Card className="p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <div>
              <h2 className="text-base font-semibold text-ink">
                Ticket Category Breakdown
              </h2>
              <p className="text-xs text-muted">
                Remaining seats respect both category and overall event limits.
              </p>
            </div>
            <Link to={`/events/${eventId}/tickets`} className="account-link text-xs">
              Edit tickets
            </Link>
          </div>
          {categories.length === 0 ? (
            <p className="text-sm text-muted">No ticket categories configured yet.</p>
          ) : (
            <ul className="space-y-3">
              {categories.map((cat) => {
                const pct =
                  cat.capacity > 0
                    ? Math.min(100, Math.round((cat.registered_count / cat.capacity) * 100))
                    : 0;
                return (
                  <li
                    key={cat.id}
                    className="rounded-xl border border-border bg-canvas p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-ink">
                          {cat.name}
                        </span>
                        <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-primary">
                          Free
                        </span>
                      </div>
                      <span className="text-xs font-semibold text-ink">
                        {cat.registered_count} / {cat.capacity} booked
                      </span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <p className="mt-1.5 text-xs text-muted">
                      {cat.remaining} remaining
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      {/* Recent Registrations + Event Management Actions */}
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[1fr_1.1fr]">
        <Card className="p-5">
          <h2 className="border-b border-border pb-3 text-base font-semibold text-ink">
            Recent Registrations
          </h2>
          {recent_registrations.length === 0 ? (
            <p className="pt-4 text-sm text-muted">
              No participants have registered for this event yet.
            </p>
          ) : (
            <ul className="divide-y divide-border pt-2">
              {recent_registrations.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink">
                      {item.participant_name ||
                        item.participant_email ||
                        item.registration_id}
                    </p>
                    <p className="truncate text-xs text-muted">
                      {item.ticket_category_name} · {formatDateTime(item.created_at)}
                    </p>
                  </div>
                  <Button onClick={() => openParticipantDetail(item.id)}>
                    View
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="border-b border-border pb-3 text-base font-semibold text-ink">
            Event Management Actions
          </h2>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link to={`/events/${eventId}/edit`} className="btn btn-secondary">
              Edit details
            </Link>
            <Link to={`/events/${eventId}/landing-page`} className="btn btn-secondary">
              Edit landing page
            </Link>
            <Link to={`/events/${eventId}/registration-form`} className="btn btn-secondary">
              Edit registration form
            </Link>
            <Link to={`/events/${eventId}/tickets`} className="btn btn-secondary">
              Edit tickets
            </Link>
            <Link to={`/events/${eventId}/publish`} className="btn btn-secondary">
              Publishing settings
            </Link>
          </div>

          <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-4">
            {isTakenDown && (
              <p className="w-full rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
                Taken down by platform administrator — cannot be published or opened publicly.
              </p>
            )}
            {event.status === "draft" && !isTakenDown && (
              <Button
                variant="primary"
                disabled={actionBusy}
                onClick={() =>
                  runStatusAction("publish", "Event published successfully.")
                }
              >
                Publish Event
              </Button>
            )}
            {event.status === "published" && (
              <>
                {event.registration_closed ? (
                  <Button
                    variant="primary"
                    disabled={actionBusy}
                    onClick={() =>
                      runStatusAction("registration-open", "Registrations reopened.")
                    }
                  >
                    Reopen Registrations
                  </Button>
                ) : (
                  <Button
                    disabled={actionBusy}
                    onClick={() =>
                      runStatusAction("registration-close", "Registrations closed.")
                    }
                  >
                    Close Registrations
                  </Button>
                )}
                <Button
                  disabled={actionBusy}
                  onClick={() =>
                    runStatusAction("unpublish", "Event unpublished and returned to draft.")
                  }
                >
                  Unpublish Event
                </Button>
              </>
            )}
            {event.status !== "cancelled" && (
              <Button
                disabled={actionBusy}
                onClick={() => setConfirmMode("cancel")}
              >
                Cancel Event
              </Button>
            )}
            <Button
              disabled={actionBusy}
              onClick={() => setConfirmMode("delete")}
            >
              <Icon name="trash" size={15} />
              Delete Event
            </Button>
          </div>
        </Card>
      </div>

      {/* Participants Search, Filters, and List */}
      <Card className="mt-6 p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
          <div>
            <h2 className="text-base font-semibold text-ink">
              Registered Participants ({participantsData.filtered_count}
              {participantsData.filtered_count !== participantsData.total_count
                ? ` of ${participantsData.total_count}`
                : ""}
              )
            </h2>
            <p className="text-xs text-muted">
              Search by participant name, email, or phone and filter by ticket category or registration date.
            </p>
          </div>
          <a href={exportUrl} download className="btn btn-secondary">
            Export CSV
          </a>
        </div>

        <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_auto] lg:items-end">
          <div>
            <label htmlFor="p-search" className="mb-1.5 block text-xs font-semibold text-muted">
              Search participants
            </label>
            <input
              id="p-search"
              type="search"
              className="control"
              placeholder="Name, email, or phone"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="p-cat" className="mb-1.5 block text-xs font-semibold text-muted">
              Ticket category
            </label>
            <select
              id="p-cat"
              className="control"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">All categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={String(cat.id)}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="p-date" className="mb-1.5 block text-xs font-semibold text-muted">
              Registration date
            </label>
            <input
              id="p-date"
              type="date"
              className="control"
              value={regDate}
              onChange={(e) => setRegDate(e.target.value)}
            />
          </div>
          <div>
            <Button
              disabled={!hasActiveFilters}
              onClick={() => {
                setSearch("");
                setCategoryId("");
                setRegDate("");
              }}
            >
              Clear filters
            </Button>
          </div>
        </div>

        {listLoading ? (
          <Loading>Loading participants…</Loading>
        ) : participantsData.participants.length === 0 ? (
          <EmptyState
            icon="users"
            title={
              hasActiveFilters
                ? "No matching participants"
                : "No participants registered yet"
            }
            description={
              hasActiveFilters
                ? "Try clearing or broadening your search and filter criteria."
                : "Published event registrations will appear here as attendees sign up."
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs uppercase tracking-wider text-muted">
                  <th className="py-2.5 pr-3 font-semibold">Reference</th>
                  <th className="px-3 py-2.5 font-semibold">Participant</th>
                  <th className="px-3 py-2.5 font-semibold">Email</th>
                  <th className="px-3 py-2.5 font-semibold">Phone</th>
                  <th className="px-3 py-2.5 font-semibold">Ticket Category</th>
                  <th className="px-3 py-2.5 font-semibold">Registered At</th>
                  <th className="py-2.5 pl-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {participantsData.participants.map((p) => (
                  <tr key={p.id} className="align-middle">
                    <td className="py-3 pr-3 font-mono text-xs font-semibold text-ink">
                      {p.registration_id}
                    </td>
                    <td className="px-3 py-3 font-medium text-ink">
                      {p.participant_name || "—"}
                    </td>
                    <td className="px-3 py-3 text-muted">
                      {p.participant_email || "—"}
                    </td>
                    <td className="px-3 py-3 text-muted">
                      {p.participant_phone || "—"}
                    </td>
                    <td className="px-3 py-3">
                      <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-primary">
                        {p.ticket_category_name}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-xs text-muted">
                      {formatDateTime(p.created_at)}
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <Button onClick={() => openParticipantDetail(p.id)}>
                        View Details
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {detailOpen && (
        <ParticipantModal
          eventId={eventId}
          detail={selectedDetail}
          loading={detailLoading}
          error={detailError}
          onClose={() => setDetailOpen(false)}
        />
      )}

      {confirmMode === "cancel" && (
        <ConfirmActionModal
          title="Cancel event?"
          body={`Cancelling ${event.name} closes public visibility and stops new registrations while preserving existing participant records.`}
          confirmLabel="Confirm cancel"
          busyLabel="Cancelling…"
          busy={actionBusy}
          onCancel={() => setConfirmMode(null)}
          onConfirm={() =>
            runStatusAction(
              "cancel",
              "Event cancelled. Existing participant records were preserved and new registrations are disabled.",
            )
          }
        />
      )}

      {confirmMode === "delete" && (
        <ConfirmActionModal
          title="Delete event?"
          body={`Deleting ${event.name} permanently removes the event, uploaded media, and all associated registration records.`}
          confirmLabel="Confirm delete"
          busyLabel="Deleting…"
          busy={actionBusy}
          onCancel={() => setConfirmMode(null)}
          onConfirm={confirmDeleteEvent}
        />
      )}
    </>
  );
}
