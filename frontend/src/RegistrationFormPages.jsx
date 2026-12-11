import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Button } from "./components/Button";
import {
  CHOICE_FIELD_TYPES,
  DynamicRegistrationForm,
  FIELD_TYPES,
  TEXT_RULE_TYPES,
  fieldTypeLabel,
} from "./components/DynamicRegistrationForm";
import { Input } from "./components/FormFields";
import { Icon } from "./components/Icon";
import { Card, ErrorMessage, Loading, PageHeading } from "./components/UI";
import { EventStepFooter, WorkflowSteps } from "./EventPages";
import { api } from "./lib/api";

function newFieldId() {
  return `fld_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function validateFieldsConfig(fields) {
  for (let i = 0; i < fields.length; i += 1) {
    const field = fields[i];
    if (!field.label?.trim()) {
      return `Field #${i + 1} needs a label.`;
    }
    if (CHOICE_FIELD_TYPES.has(field.type)) {
      const cleaned = (field.options || []).map((o) => o.trim()).filter(Boolean);
      if (cleaned.length === 0) {
        return `Add at least one option for "${field.label.trim()}".`;
      }
      const lower = cleaned.map((o) => o.toLowerCase());
      if (new Set(lower).size !== lower.length) {
        return `Remove duplicate options in "${field.label.trim()}".`;
      }
    }
    if (TEXT_RULE_TYPES.has(field.type)) {
      const minLen =
        field.min_length !== undefined && field.min_length !== "" && field.min_length !== null
          ? Number(field.min_length)
          : null;
      const maxLen =
        field.max_length !== undefined && field.max_length !== "" && field.max_length !== null
          ? Number(field.max_length)
          : null;
      if (minLen !== null && maxLen !== null && minLen > maxLen) {
        return `Minimum length cannot exceed maximum length in "${field.label.trim()}".`;
      }
    }
    if (field.type === "number") {
      const minVal =
        field.min_value !== undefined && field.min_value !== "" && field.min_value !== null
          ? Number(field.min_value)
          : null;
      const maxVal =
        field.max_value !== undefined && field.max_value !== "" && field.max_value !== null
          ? Number(field.max_value)
          : null;
      if (minVal !== null && maxVal !== null && minVal > maxVal) {
        return `Minimum value cannot exceed maximum value in "${field.label.trim()}".`;
      }
    }
  }
  return "";
}

export function RegistrationFormBuilder() {
  const { eventId } = useParams();
  const [event, setEvent] = useState(null);
  const [fields, setFields] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api
      .get(`/events/${eventId}/registration-form`)
      .then(({ data }) => {
        if (!active) return;
        setEvent(data.event);
        setFields(data.fields || []);
        setEditingId((data.fields || [])[0]?.id || null);
        setDirty(false);
      })
      .catch((err) => {
        if (active) {
          setError(
            err.response?.data?.error?.message ||
              "Unable to load registration form configuration.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [eventId]);

  useEffect(() => {
    if (!dirty) return;
    function onBeforeUnload(e) {
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  function updateFields(next) {
    setFields(next);
    setDirty(true);
    setNotice("");
  }

  function addField() {
    const created = {
      id: newFieldId(),
      label: "New Field",
      type: "short_text",
      required: false,
      options: [],
    };
    updateFields([...fields, created]);
    setEditingId(created.id);
  }

  function patchField(fieldId, patch) {
    updateFields(
      fields.map((item) => {
        if (item.id !== fieldId) return item;
        const updated = { ...item, ...patch };
        if (
          patch.type &&
          CHOICE_FIELD_TYPES.has(patch.type) &&
          (!updated.options || updated.options.length === 0)
        ) {
          updated.options = ["Option 1", "Option 2"];
        }
        if (patch.type && !CHOICE_FIELD_TYPES.has(patch.type)) {
          updated.options = [];
        }
        if (patch.type && !TEXT_RULE_TYPES.has(patch.type)) {
          updated.min_length = null;
          updated.max_length = null;
        }
        if (patch.type && patch.type !== "number") {
          updated.min_value = null;
          updated.max_value = null;
        }
        return updated;
      }),
    );
  }

  function removeField(fieldId) {
    if (editingId === fieldId) setEditingId(null);
    updateFields(fields.filter((item) => item.id !== fieldId));
  }

  async function saveForm() {
    const problem = validateFieldsConfig(fields);
    if (problem) {
      setError(problem);
      return;
    }
    const payloadFields = fields.map((f) => {
      const isText = TEXT_RULE_TYPES.has(f.type);
      const isNum = f.type === "number";
      const parseOptionalInt = (v) =>
        v !== undefined && v !== null && String(v).trim() !== ""
          ? parseInt(String(v), 10)
          : null;
      const parseOptionalFloat = (v) =>
        v !== undefined && v !== null && String(v).trim() !== ""
          ? Number(v)
          : null;
      return {
        id: f.id,
        label: f.label.trim(),
        type: f.type,
        required: Boolean(f.required),
        options: CHOICE_FIELD_TYPES.has(f.type)
          ? (f.options || []).map((o) => o.trim()).filter(Boolean)
          : [],
        min_length: isText ? parseOptionalInt(f.min_length) : null,
        max_length: isText ? parseOptionalInt(f.max_length) : null,
        min_value: isNum ? parseOptionalFloat(f.min_value) : null,
        max_value: isNum ? parseOptionalFloat(f.max_value) : null,
      };
    });
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const { data } = await api.put(`/events/${eventId}/registration-form`, {
        fields: payloadFields,
      });
      setFields(data.fields || []);
      setDirty(false);
      setNotice("Registration form saved.");
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          "Unable to save registration form.",
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <Card className="p-6">
        <Loading>Loading registration form builder…</Loading>
      </Card>
    );
  }

  if (!event) {
    return (
      <Card className="p-6">
        <ErrorMessage>{error || "Event not found."}</ErrorMessage>
        <Link to="/events" className="btn btn-secondary">
          Back to events
        </Link>
      </Card>
    );
  }

  return (
    <>
      <PageHeading
        label={event.name}
        title="Registration Form"
        action={
          <div className="flex flex-wrap items-center gap-2">
            {dirty && (
              <span className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">
                Unsaved changes
              </span>
            )}
            <Link
              to={`/events/${eventId}/landing-page`}
              onClick={(e) => {
                if (dirty && !window.confirm("You have unsaved changes. Leave this step without saving?")) {
                  e.preventDefault();
                }
              }}
              className="btn btn-secondary"
            >
              ← Landing Page
            </Link>
            <Link to={`/events/${eventId}/preview`} className="btn btn-secondary">
              <Icon name="eye" size={15} />
              Page Preview
            </Link>
            <Link to={`/events/${eventId}/tickets`} className="btn btn-secondary">
              Next: Tickets
            </Link>
            <Button variant="primary" disabled={saving} onClick={saveForm}>
              {saving ? <Loading>Saving…</Loading> : "Save Form"}
            </Button>
          </div>
        }
      >
        Design the participant signup fields for this event. Field changes update the live preview immediately.
      </PageHeading>

      <WorkflowSteps activeStep={3} eventId={eventId} dirty={dirty} />

      {notice && (
        <p
          role="status"
          className="mb-4 rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-medium text-teal-900"
        >
          {notice}
        </p>
      )}
      <ErrorMessage>{error}</ErrorMessage>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        {/* LEFT PANEL — FORM EDITOR */}
        <Card className="p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <div>
              <h2 className="text-base font-semibold text-ink">Form Fields</h2>
              <p className="text-xs text-muted">
                Add, edit, or remove registration fields and configure choice options.
              </p>
            </div>
            <Button variant="primary" onClick={addField}>
              <Icon name="plus" size={15} />
              Add Field
            </Button>
          </div>

          {fields.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-canvas p-6 text-center">
              <p className="text-sm font-medium text-ink">No fields configured</p>
              <p className="mt-1 text-xs text-muted">
                Click Add Field to build your event registration form.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {fields.map((field) => {
                const isEditing = editingId === field.id;
                const hasChoices = CHOICE_FIELD_TYPES.has(field.type);
                return (
                  <div
                    key={field.id}
                    className={
                      "rounded-xl border p-3.5 " +
                      (isEditing
                        ? "border-primary bg-teal-50/30"
                        : "border-border bg-white")
                    }
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink">
                          {field.label || "Untitled field"}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                            {fieldTypeLabel(field.type)}
                          </span>
                          <span
                            className={
                              "rounded-full px-2 py-0.5 font-medium " +
                              (field.required
                                ? "bg-teal-50 text-primary"
                                : "bg-slate-100 text-muted")
                            }
                          >
                            {field.required ? "Required" : "Optional"}
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <Button
                          aria-label={
                            isEditing
                              ? `Done editing ${field.label}`
                              : `Edit ${field.label}`
                          }
                          onClick={() => setEditingId(isEditing ? null : field.id)}
                        >
                          {isEditing ? "Done" : "Edit"}
                        </Button>
                        <Button
                          aria-label={`Remove ${field.label}`}
                          onClick={() => removeField(field.id)}
                        >
                          Remove
                        </Button>
                      </div>
                    </div>

                    {isEditing && (
                      <div className="mt-4 space-y-3 border-t border-border pt-3">
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Input
                            label="Field label"
                            value={field.label}
                            maxLength={120}
                            onChange={(e) =>
                              patchField(field.id, { label: e.target.value })
                            }
                            placeholder="e.g. College, Branch, Age"
                          />
                          <div>
                            <label
                              htmlFor={`type-${field.id}`}
                              className="mb-1.5 block text-sm font-medium"
                            >
                              Field type
                            </label>
                            <select
                              id={`type-${field.id}`}
                              className="control"
                              value={field.type}
                              onChange={(e) =>
                                patchField(field.id, { type: e.target.value })
                              }
                            >
                              {FIELD_TYPES.map(([key, label]) => (
                                <option key={key} value={key}>
                                  {label}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <label className="inline-flex items-center gap-2 text-sm font-medium text-ink">
                          <input
                            type="checkbox"
                            checked={Boolean(field.required)}
                            onChange={(e) =>
                              patchField(field.id, { required: e.target.checked })
                            }
                          />
                          Required field
                        </label>

                        {TEXT_RULE_TYPES.has(field.type) && (
                          <div className="grid gap-3 rounded-lg border border-border bg-canvas p-3 sm:grid-cols-2">
                            <Input
                              label="Min length (optional)"
                              type="number"
                              min="0"
                              max="5000"
                              value={field.min_length ?? ""}
                              onChange={(e) =>
                                patchField(field.id, {
                                  min_length: e.target.value === "" ? null : Number(e.target.value),
                                })
                              }
                            />
                            <Input
                              label="Max length (optional)"
                              type="number"
                              min="1"
                              max="5000"
                              value={field.max_length ?? ""}
                              onChange={(e) =>
                                patchField(field.id, {
                                  max_length: e.target.value === "" ? null : Number(e.target.value),
                                })
                              }
                            />
                          </div>
                        )}

                        {field.type === "number" && (
                          <div className="grid gap-3 rounded-lg border border-border bg-canvas p-3 sm:grid-cols-2">
                            <Input
                              label="Min value (optional)"
                              type="number"
                              step="any"
                              value={field.min_value ?? ""}
                              onChange={(e) =>
                                patchField(field.id, {
                                  min_value: e.target.value === "" ? null : Number(e.target.value),
                                })
                              }
                            />
                            <Input
                              label="Max value (optional)"
                              type="number"
                              step="any"
                              value={field.max_value ?? ""}
                              onChange={(e) =>
                                patchField(field.id, {
                                  max_value: e.target.value === "" ? null : Number(e.target.value),
                                })
                              }
                            />
                          </div>
                        )}

                        {field.type === "file" && (
                          <p className="rounded-lg border border-border bg-canvas px-3 py-2 text-xs text-muted">
                            Accepts PDF, PNG, or JPEG files up to 5 MB. Uploaded participant files stay private to your organization.
                          </p>
                        )}

                        {hasChoices && (
                          <div className="space-y-2 rounded-lg border border-border bg-canvas p-3">
                            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                              Options
                            </p>
                            {(field.options || []).map((option, optIdx) => (
                              <div key={optIdx} className="flex gap-2">
                                <input
                                  aria-label={`Option ${optIdx + 1}`}
                                  className="control"
                                  value={option}
                                  maxLength={120}
                                  onChange={(e) => {
                                    const nextOpts = [...(field.options || [])];
                                    nextOpts[optIdx] = e.target.value;
                                    patchField(field.id, { options: nextOpts });
                                  }}
                                />
                                <Button
                                  aria-label={`Remove option ${optIdx + 1}`}
                                  onClick={() =>
                                    patchField(field.id, {
                                      options: (field.options || []).filter(
                                        (_, idx) => idx !== optIdx,
                                      ),
                                    })
                                  }
                                >
                                  Remove
                                </Button>
                              </div>
                            ))}
                            <Button
                              onClick={() =>
                                patchField(field.id, {
                                  options: [
                                    ...(field.options || []),
                                    `Option ${(field.options || []).length + 1}`,
                                  ],
                                })
                              }
                            >
                              <Icon name="plus" size={14} />
                              Add option
                            </Button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* RIGHT PANEL — FORM PREVIEW */}
        <Card className="p-5 lg:sticky lg:top-4">
          <div className="mb-4 border-b border-border pb-3">
            <p className="eyebrow text-primary">Form Preview</p>
            <h2 className="mt-1 text-lg font-semibold text-ink">
              {event.name} — Event Registration
            </h2>
            <p className="mt-1 text-xs text-muted">
              Test field validation below. Preview submissions do not save participant records.
            </p>
          </div>
          <DynamicRegistrationForm
            fields={fields}
            primaryColor="#0D9488"
            previewMode
            submitLabel="Validate Preview"
          />
        </Card>
      </div>

      <EventStepFooter
        eventId={eventId}
        prevTo={`/events/${eventId}/landing-page`}
        prevLabel="Previous: Landing Page"
        nextTo={`/events/${eventId}/tickets`}
        nextLabel="Next: Tickets"
        dirty={dirty}
      />
    </>
  );
}
