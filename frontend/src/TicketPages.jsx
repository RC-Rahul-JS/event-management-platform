import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Button } from "./components/Button";
import { Input } from "./components/FormFields";
import { Icon } from "./components/Icon";
import { Card, EmptyState, ErrorMessage, Loading, PageHeading } from "./components/UI";
import { EventStepFooter, WorkflowSteps } from "./EventPages";
import { api } from "./lib/api";

function toDateTimeLocal(value) {
  if (!value) return "";
  return String(value).slice(0, 16);
}

function errorMessage(err, fallback) {
  return err.response?.data?.error?.message || fallback;
}

export function TicketsPage() {
  const { eventId } = useParams();
  const [workspace, setWorkspace] = useState(null);
  const [maxReg, setMaxReg] = useState("");
  const [startAt, setStartAt] = useState("");
  const [endAt, setEndAt] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);

  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newCapacity, setNewCapacity] = useState("50");
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState("");
  const [editCapacity, setEditCapacity] = useState("");
  const [catBusy, setCatBusy] = useState(false);

  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  function applyWorkspace(data) {
    setWorkspace(data);
    setMaxReg(
      data.settings?.max_registrations != null
        ? String(data.settings.max_registrations)
        : "",
    );
    setStartAt(toDateTimeLocal(data.settings?.registration_start_at));
    setEndAt(toDateTimeLocal(data.settings?.registration_end_at));
  }

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api
      .get(`/events/${eventId}/tickets`)
      .then(({ data }) => {
        if (active) applyWorkspace(data);
      })
      .catch((err) => {
        if (active) setError(errorMessage(err, "Unable to load ticket configuration."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [eventId]);

  async function saveSettings(e) {
    if (e) e.preventDefault();
    setError("");
    setNotice("");

    const trimmedMax = maxReg.trim();
    const parsedMax = trimmedMax ? Number(trimmedMax) : null;
    if (
      parsedMax !== null &&
      (!Number.isInteger(parsedMax) || parsedMax < 1 || parsedMax > 1000000)
    ) {
      setError("Maximum event registrations must be a whole number of at least 1.");
      return;
    }
    if ((startAt && !endAt) || (!startAt && endAt)) {
      setError("Provide both registration start and end date/time.");
      return;
    }
    if (startAt && endAt && endAt <= startAt) {
      setError("Registration end date and time must be after start date and time.");
      return;
    }

    setSavingSettings(true);
    try {
      const { data } = await api.put(`/events/${eventId}/registration-settings`, {
        max_registrations: parsedMax,
        registration_start_at: startAt || null,
        registration_end_at: endAt || null,
      });
      applyWorkspace(data);
      setNotice("Registration settings saved.");
    } catch (err) {
      setError(errorMessage(err, "Unable to save registration settings."));
    } finally {
      setSavingSettings(false);
    }
  }

  async function createCategory(e) {
    e.preventDefault();
    setError("");
    setNotice("");
    const name = newName.trim();
    const capacity = Number(newCapacity);
    if (!name) {
      setError("Ticket category name is required.");
      return;
    }
    if (!Number.isInteger(capacity) || capacity < 1) {
      setError("Category capacity must be at least 1.");
      return;
    }
    setCatBusy(true);
    try {
      await api.post(`/events/${eventId}/tickets`, { name, capacity });
      const { data } = await api.get(`/events/${eventId}/tickets`);
      applyWorkspace(data);
      setNewName("");
      setNewCapacity("50");
      setAdding(false);
      setNotice(`Added "${name}" ticket category.`);
    } catch (err) {
      setError(errorMessage(err, "Unable to add ticket category."));
    } finally {
      setCatBusy(false);
    }
  }

  async function saveCategoryEdit(categoryId) {
    setError("");
    setNotice("");
    const name = editName.trim();
    const capacity = Number(editCapacity);
    if (!name) {
      setError("Ticket category name is required.");
      return;
    }
    if (!Number.isInteger(capacity) || capacity < 1) {
      setError("Category capacity must be at least 1.");
      return;
    }
    setCatBusy(true);
    try {
      await api.put(`/events/${eventId}/tickets/${categoryId}`, { name, capacity });
      const { data } = await api.get(`/events/${eventId}/tickets`);
      applyWorkspace(data);
      setEditingId(null);
      setNotice(`Updated "${name}" ticket category.`);
    } catch (err) {
      setError(errorMessage(err, "Unable to update ticket category."));
    } finally {
      setCatBusy(false);
    }
  }

  async function removeCategory(cat) {
    setError("");
    setNotice("");
    setCatBusy(true);
    try {
      await api.delete(`/events/${eventId}/tickets/${cat.id}`);
      const { data } = await api.get(`/events/${eventId}/tickets`);
      applyWorkspace(data);
      if (editingId === cat.id) setEditingId(null);
      setNotice(`Removed "${cat.name}" ticket category.`);
    } catch (err) {
      setError(errorMessage(err, "Unable to remove ticket category."));
    } finally {
      setCatBusy(false);
    }
  }

  if (loading) {
    return (
      <Card className="p-6">
        <Loading>Loading tickets and capacity…</Loading>
      </Card>
    );
  }

  if (!workspace?.event) {
    return (
      <Card className="p-6">
        <ErrorMessage>{error || "Event not found."}</ErrorMessage>
        <Link to="/events" className="btn btn-secondary">
          Back to events
        </Link>
      </Card>
    );
  }

  const { event, categories = [], availability } = workspace;

  return (
    <>
      <PageHeading
        label={event.name}
        title="Tickets and Capacity"
        action={
          <div className="flex flex-wrap gap-2">
            <Link to={`/events/${eventId}/registration-form`} className="btn btn-secondary">
              ← Registration Form
            </Link>
            <Link to={`/events/${eventId}/publish`} className="btn btn-secondary">
              Next: Publish
            </Link>
            <Button
              variant="primary"
              disabled={savingSettings}
              onClick={() => saveSettings()}
            >
              {savingSettings ? <Loading>Saving…</Loading> : "Save Changes"}
            </Button>
          </div>
        }
      >
        Configure event registration limits, open/close schedule, and free ticket categories.
      </PageHeading>

      <WorkflowSteps activeStep={4} eventId={eventId} />

      {notice && (
        <p
          role="status"
          className="mb-4 rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-medium text-teal-900"
        >
          {notice}
        </p>
      )}
      <ErrorMessage>{error}</ErrorMessage>

      <div className="space-y-6">
        <Card className="p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <div>
              <h2 className="text-base font-semibold text-ink">
                Registration Settings
              </h2>
              <p className="text-xs text-muted">
                Control overall capacity and when attendees can register.
              </p>
            </div>
            <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-primary">
              All tickets are free
            </span>
          </div>

          <form
            className="grid gap-4 md:grid-cols-3"
            noValidate
            onSubmit={saveSettings}
          >
            <Input
              label="Maximum event registrations"
              type="number"
              min="1"
              max="1000000"
              placeholder="e.g. 250"
              value={maxReg}
              onChange={(e) => setMaxReg(e.target.value)}
            />
            <Input
              label="Registration start date and time"
              type="datetime-local"
              value={startAt}
              onChange={(e) => setStartAt(e.target.value)}
            />
            <Input
              label="Registration end date and time"
              type="datetime-local"
              value={endAt}
              onChange={(e) => setEndAt(e.target.value)}
            />
          </form>

          {availability && (
            <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-border pt-4 text-xs text-muted">
              <span>
                Registrations:{" "}
                <strong className="text-ink">{availability.total_registrations}</strong>
              </span>
              <span>
                Event seats remaining:{" "}
                <strong className="text-ink">
                  {availability.event_remaining != null
                    ? availability.event_remaining
                    : "Not set"}
                </strong>
              </span>
              <span>
                Public slug: <strong className="text-ink">/event/{event.slug}</strong>
              </span>
            </div>
          )}
        </Card>

        <Card className="p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <div>
              <h2 className="text-base font-semibold text-ink">
                Ticket Categories
              </h2>
              <p className="text-xs text-muted">
                Category availability respects both category capacity and the overall event limit.
              </p>
            </div>
            <Button
              variant="primary"
              onClick={() => {
                setAdding((v) => !v);
                setEditingId(null);
              }}
            >
              <Icon name="plus" size={15} />
              Add Category
            </Button>
          </div>

          {adding && (
            <form
              onSubmit={createCategory}
              className="mb-5 grid gap-3 rounded-xl border border-primary/40 bg-teal-50/30 p-4 sm:grid-cols-[1.4fr_0.8fr_auto] sm:items-end"
              noValidate
            >
              <Input
                label="Category name"
                placeholder="e.g. General Admission, Student Pass, VIP Pass"
                maxLength={120}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
              <Input
                label="Maximum quantity"
                type="number"
                min="1"
                max="1000000"
                value={newCapacity}
                onChange={(e) => setNewCapacity(e.target.value)}
              />
              <div className="flex gap-2">
                <Button type="submit" variant="primary" disabled={catBusy}>
                  {catBusy ? "Adding…" : "Save Category"}
                </Button>
                <Button onClick={() => setAdding(false)}>Cancel</Button>
              </div>
            </form>
          )}

          {categories.length === 0 ? (
            <EmptyState
              icon="calendar"
              title="No ticket categories yet"
              body="Add at least one free ticket category such as General Admission or Student Pass before publishing."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs uppercase tracking-wider text-muted">
                    <th className="py-2.5 pr-4 font-semibold">Category</th>
                    <th className="px-3 py-2.5 font-semibold">Type</th>
                    <th className="px-3 py-2.5 font-semibold">Capacity</th>
                    <th className="px-3 py-2.5 font-semibold">Registrations</th>
                    <th className="px-3 py-2.5 font-semibold">Remaining seats</th>
                    <th className="py-2.5 pl-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {categories.map((cat) => {
                    const isEditing = editingId === cat.id;
                    return (
                      <tr key={cat.id} className="align-middle">
                        <td className="py-3 pr-4 font-medium text-ink">
                          {isEditing ? (
                            <input
                              aria-label="Edit category name"
                              className="control"
                              maxLength={120}
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                            />
                          ) : (
                            cat.name
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-primary">
                            Free
                          </span>
                        </td>
                        <td className="px-3 py-3 text-ink">
                          {isEditing ? (
                            <input
                              aria-label="Edit category capacity"
                              type="number"
                              min="1"
                              max="1000000"
                              className="control w-28"
                              value={editCapacity}
                              onChange={(e) => setEditCapacity(e.target.value)}
                            />
                          ) : (
                            cat.capacity
                          )}
                        </td>
                        <td className="px-3 py-3 text-muted">
                          {cat.registered_count}
                        </td>
                        <td className="px-3 py-3 font-semibold text-ink">
                          {cat.remaining}
                        </td>
                        <td className="py-3 pl-3 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-2">
                            {isEditing ? (
                              <>
                                <Button
                                  variant="primary"
                                  disabled={catBusy}
                                  onClick={() => saveCategoryEdit(cat.id)}
                                >
                                  Save
                                </Button>
                                <Button onClick={() => setEditingId(null)}>
                                  Cancel
                                </Button>
                              </>
                            ) : (
                              <>
                                <Button
                                  aria-label={`Edit ${cat.name}`}
                                  onClick={() => {
                                    setEditingId(cat.id);
                                    setEditName(cat.name);
                                    setEditCapacity(String(cat.capacity));
                                    setAdding(false);
                                  }}
                                >
                                  Edit
                                </Button>
                                <Button
                                  aria-label={`Remove ${cat.name}`}
                                  disabled={catBusy}
                                  onClick={() => removeCategory(cat)}
                                >
                                  Remove
                                </Button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <EventStepFooter
        eventId={eventId}
        prevTo={`/events/${eventId}/registration-form`}
        prevLabel="Previous: Registration Form"
        nextTo={`/events/${eventId}/publish`}
        nextLabel="Next: Publish"
      />
    </>
  );
}
