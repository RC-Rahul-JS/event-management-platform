import { useState } from "react";

export const FIELD_TYPES = [
  ["short_text", "Short text"],
  ["long_text", "Long text"],
  ["email", "Email"],
  ["phone", "Phone"],
  ["number", "Number"],
  ["dropdown", "Dropdown"],
  ["radio", "Radio"],
  ["checkbox", "Checkbox"],
  ["date", "Date"],
  ["file", "File upload"],
];

export const CHOICE_FIELD_TYPES = new Set(["dropdown", "radio", "checkbox"]);
export const TEXT_RULE_TYPES = new Set(["short_text", "long_text"]);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_UPLOAD_TYPES = new Set(["application/pdf", "image/png", "image/jpeg"]);

export function fieldTypeLabel(type) {
  return FIELD_TYPES.find(([key]) => key === type)?.[1] || type;
}

export function validateRegistrationValues(fields, values) {
  const errors = {};
  for (const field of fields) {
    const raw = values[field.id];
    const options = field.options || [];

    if (field.type === "file") {
      const hasFile = raw && typeof File !== "undefined" && raw instanceof File;
      if (!hasFile) {
        if (field.required) {
          errors[field.id] = `${field.label} is required.`;
        }
        continue;
      }
      const lowerName = (raw.name || "").toLowerCase();
      const validExt =
        lowerName.endsWith(".pdf") ||
        lowerName.endsWith(".png") ||
        lowerName.endsWith(".jpg") ||
        lowerName.endsWith(".jpeg");
      if (!validExt || (raw.type && !ALLOWED_UPLOAD_TYPES.has(raw.type))) {
        errors[field.id] = `Upload a PDF, PNG, or JPEG file for ${field.label}.`;
      } else if (raw.size > MAX_UPLOAD_BYTES) {
        errors[field.id] = `${field.label} must be 5 MB or smaller.`;
      }
      continue;
    }

    if (field.type === "checkbox") {
      const selected = Array.isArray(raw) ? raw : [];
      if (field.required && selected.length === 0) {
        errors[field.id] = `${field.label} is required.`;
        continue;
      }
      if (selected.some((item) => !options.includes(item))) {
        errors[field.id] = `Choose valid options for ${field.label}.`;
      }
      continue;
    }

    const text = raw == null ? "" : String(raw).trim();
    if (!text) {
      if (field.required) {
        errors[field.id] = `${field.label} is required.`;
      }
      continue;
    }

    if (TEXT_RULE_TYPES.has(field.type)) {
      if (field.min_length != null && text.length < Number(field.min_length)) {
        errors[field.id] = `${field.label} must be at least ${field.min_length} characters.`;
      } else if (field.max_length != null && text.length > Number(field.max_length)) {
        errors[field.id] = `${field.label} must be ${field.max_length} characters or fewer.`;
      }
    } else if (field.type === "email") {
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(text)) {
        errors[field.id] = `Enter a valid email address for ${field.label}.`;
      }
    } else if (field.type === "phone") {
      const digits = text.replace(/\D/g, "").length;
      if (!/^\+?[0-9() .-]+$/.test(text) || digits < 7 || digits > 15) {
        errors[field.id] = "Enter a phone number with 7 to 15 digits.";
      }
    } else if (field.type === "number") {
      const num = Number(text);
      if (!Number.isFinite(num)) {
        errors[field.id] = `Enter a valid number for ${field.label}.`;
      } else if (field.min_value != null && num < Number(field.min_value)) {
        errors[field.id] = `${field.label} must be at least ${field.min_value}.`;
      } else if (field.max_value != null && num > Number(field.max_value)) {
        errors[field.id] = `${field.label} must be ${field.max_value} or less.`;
      }
    } else if (field.type === "date") {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || Number.isNaN(Date.parse(text))) {
        errors[field.id] = `Enter a valid date for ${field.label}.`;
      }
    } else if (
      (field.type === "dropdown" || field.type === "radio") &&
      !options.includes(text)
    ) {
      errors[field.id] = `Select a valid option for ${field.label}.`;
    }
  }
  return errors;
}

const inputBaseClass =
  "w-full min-w-0 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#0D9488] focus:outline-none";

export function DynamicRegistrationForm({
  fields = [],
  primaryColor = "#0D9488",
  submitLabel = "Validate Preview",
  previewMode = true,
  publicMode = false,
  selectedTicket = null,
  requiresTicketSelection = false,
  disabled = false,
  disabledMessage = "",
  submitting = false,
  submitError = "",
  onRegisterSubmit = null,
  onSubmit,
}) {
  const [values, setValues] = useState({});
  const [errors, setErrors] = useState({});
  const [validBanner, setValidBanner] = useState("");

  if (fields.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-600">
        No registration fields configured yet. Add fields in the Registration Form builder.
      </div>
    );
  }

  function setValue(fieldId, val) {
    setValues((prev) => ({ ...prev, [fieldId]: val }));
    setValidBanner("");
    setErrors((prev) => {
      if (!prev[fieldId]) return prev;
      const next = { ...prev };
      delete next[fieldId];
      return next;
    });
  }

  function toggleCheckbox(fieldId, option) {
    const current = Array.isArray(values[fieldId]) ? values[fieldId] : [];
    const next = current.includes(option)
      ? current.filter((item) => item !== option)
      : [...current, option];
    setValue(fieldId, next);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (disabled || submitting) return;
    const validationErrors = validateRegistrationValues(fields, values);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      setValidBanner("");
      return;
    }
    if (publicMode && requiresTicketSelection && !selectedTicket) {
      setValidBanner("");
      setErrors((prev) => ({
        ...prev,
        _ticket: "Select an available free ticket category above to continue.",
      }));
      return;
    }
    if (publicMode && onRegisterSubmit) {
      await onRegisterSubmit(values);
      return;
    }
    if (publicMode) {
      const ticketText = selectedTicket ? ` for ${selectedTicket.name} (Free)` : "";
      setValidBanner(
        `Your details${ticketText} passed validation. Participant registration submission and confirmation emails open in Phase 06.`,
      );
      return;
    }
    if (previewMode) {
      setValidBanner(
        "All inputs passed validation (preview only — real submissions open in Phase 06).",
      );
      return;
    }
    if (onSubmit) onSubmit(values);
  }

  return (
    <form className="grid gap-4 md:grid-cols-2" noValidate onSubmit={handleSubmit}>
      {fields.map((field) => {
        const isWide =
          field.type === "long_text" ||
          field.type === "radio" ||
          field.type === "checkbox";
        const err = errors[field.id];
        const controlId = `reg-field-${field.id}`;

        return (
          <div
            key={field.id}
            className={`min-w-0 ${isWide ? "md:col-span-2" : ""}`}
          >
            {field.type === "radio" || field.type === "checkbox" ? (
              <fieldset>
                <legend className="mb-1.5 block text-sm font-semibold text-[#0F172A]">
                  {field.label}
                  {field.required && (
                    <span className="ml-1 text-[#DC2626]" aria-hidden="true">
                      *
                    </span>
                  )}
                </legend>
                <div className="flex flex-wrap gap-2">
                  {(field.options || []).map((option) => {
                    const checked =
                      field.type === "checkbox"
                        ? Array.isArray(values[field.id]) &&
                          values[field.id].includes(option)
                        : values[field.id] === option;
                    return (
                      <label
                        key={option}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] hover:bg-slate-50"
                      >
                        <input
                          type={field.type === "checkbox" ? "checkbox" : "radio"}
                          name={controlId}
                          value={option}
                          checked={checked}
                          onChange={() =>
                            field.type === "checkbox"
                              ? toggleCheckbox(field.id, option)
                              : setValue(field.id, option)
                          }
                        />
                        <span>{option}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            ) : (
              <>
                <label
                  htmlFor={controlId}
                  className="mb-1.5 block text-sm font-semibold text-[#0F172A]"
                >
                  {field.label}
                  {field.required && (
                    <span className="ml-1 text-[#DC2626]" aria-hidden="true">
                      *
                    </span>
                  )}
                </label>

                {field.type === "long_text" ? (
                  <textarea
                    id={controlId}
                    rows={3}
                    required={field.required}
                    value={values[field.id] ?? ""}
                    onChange={(e) => setValue(field.id, e.target.value)}
                    className={`${inputBaseClass} resize-y`}
                  />
                ) : field.type === "dropdown" ? (
                  <select
                    id={controlId}
                    required={field.required}
                    value={values[field.id] ?? ""}
                    onChange={(e) => setValue(field.id, e.target.value)}
                    className={inputBaseClass}
                  >
                    <option value="">Select {field.label}</option>
                    {(field.options || []).map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                ) : field.type === "file" ? (
                  <div>
                    <input
                      id={controlId}
                      type="file"
                      accept=".pdf,image/png,image/jpeg"
                      required={field.required}
                      onChange={(e) => setValue(field.id, e.target.files?.[0] || null)}
                      className={inputBaseClass}
                    />
                    <p className="mt-1 text-[11px] text-slate-500">
                      {values[field.id]?.name
                        ? `Selected: ${values[field.id].name}`
                        : "PDF, PNG, or JPEG up to 5 MB."}
                    </p>
                  </div>
                ) : (
                  <input
                    id={controlId}
                    type={
                      field.type === "email"
                        ? "email"
                        : field.type === "phone"
                          ? "tel"
                          : field.type === "number"
                            ? "number"
                            : field.type === "date"
                              ? "date"
                              : "text"
                    }
                    required={field.required}
                    value={values[field.id] ?? ""}
                    onChange={(e) => setValue(field.id, e.target.value)}
                    className={inputBaseClass}
                  />
                )}
              </>
            )}

            {err && (
              <p role="alert" className="mt-1 text-xs font-medium text-[#DC2626]">
                {err}
              </p>
            )}
          </div>
        );
      })}

      {errors._ticket && (
        <p role="alert" className="text-xs font-medium text-[#DC2626] md:col-span-2">
          {errors._ticket}
        </p>
      )}

      {submitError && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-[#DC2626] md:col-span-2">
          {submitError}
        </p>
      )}

      {disabled && disabledMessage && (
        <p
          role="status"
          className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900 md:col-span-2"
        >
          {disabledMessage}
        </p>
      )}

      {validBanner && (
        <p
          role="status"
          className="rounded-lg border border-teal-200 bg-teal-50 px-3.5 py-2.5 text-xs font-medium text-teal-900 md:col-span-2"
        >
          {validBanner}
        </p>
      )}

      <div className="pt-1 md:col-span-2">
        <button
          type="submit"
          disabled={disabled || submitting}
          className="inline-flex min-h-10 items-center justify-center rounded-lg px-5 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
          style={{ backgroundColor: primaryColor }}
        >
          {submitting ? "Submitting Registration…" : submitLabel}
        </button>
      </div>
    </form>
  );
}
