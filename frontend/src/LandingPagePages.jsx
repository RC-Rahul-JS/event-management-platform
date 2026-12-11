import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { Button } from "./components/Button";
import { Input, Textarea } from "./components/FormFields";
import { Icon } from "./components/Icon";
import { LandingPageRenderer, mediaUrl } from "./components/LandingPageRenderer";
import { Card, ErrorMessage, Loading, PageHeading } from "./components/UI";
import { EventStepFooter, WorkflowSteps } from "./EventPages";
import { api } from "./lib/api";

const SECTION_CATALOG = [
  ["about", "About the Event", "Optional intro image and overview"],
  ["schedule", "Event Schedule", "Timeline of sessions and timings"],
  ["speakers", "Speakers / Guests", "Speaker cards, roles, and photos"],
  ["sponsors", "Sponsors", "Partner names and sponsor logos"],
  ["venue", "Venue Details", "Address, directions, and online info"],
  ["faq", "FAQs", "Frequently asked questions"],
  ["contact", "Contact Information", "Organizer email, phone, and notes"],
];

const THEME_PRESETS = [
  {
    label: "EventFlow Teal",
    primary_color: "#0F766E",
    background_color: "#F8FAFC",
    text_color: "#0F172A",
  },
  {
    label: "Royal Indigo",
    primary_color: "#3730A3",
    background_color: "#F8FAFF",
    text_color: "#1E1B4B",
  },
  {
    label: "Warm Terracotta",
    primary_color: "#B45309",
    background_color: "#FFFBEB",
    text_color: "#292524",
  },
];

function newId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function createEmptySection(type, event) {
  const title = SECTION_CATALOG.find(([key]) => key === type)?.[1] || "Section";
  const base = { id: newId(type), type, title, content: "", data: {} };
  if (type === "about") base.data = { image: null };
  if (type === "schedule") {
    base.data = {
      items: [{ id: newId("sch"), time: "", title: "", description: "" }],
    };
  }
  if (type === "speakers") {
    base.data = {
      items: [{ id: newId("spk"), name: "", designation: "", description: "", photo: null }],
    };
  }
  if (type === "sponsors") {
    base.data = { items: [{ id: newId("spn"), name: "", logo: null }] };
  }
  if (type === "venue") {
    base.data = {
      venue_name: event?.venue || "",
      address: event?.venue || "",
      location_details: "",
      online_details: event?.online_event_url || "",
    };
  }
  if (type === "faq") {
    base.data = {
      items: [{ id: newId("faq"), question: "", answer: "" }],
    };
  }
  if (type === "contact") {
    base.data = {
      organizer_name: event?.organizer_name || "",
      contact_email: event?.contact_email || "",
      contact_phone: event?.contact_phone || "",
      additional_info: "",
    };
  }
  return base;
}

function sectionMeta(type) {
  return (
    SECTION_CATALOG.find(([key]) => key === type) || [
      type,
      type,
      "Customize this section.",
    ]
  );
}

function sectionSummary(section) {
  const items = section.data?.items;
  if (Array.isArray(items)) {
    return `${items.length} ${items.length === 1 ? "item" : "items"}`;
  }
  if (section.type === "about") return section.content ? "Configured" : "Empty";
  if (section.type === "venue") return section.data?.venue_name || "Location";
  if (section.type === "contact") return section.data?.organizer_name || "Contact";
  return "";
}

function validateLandingSections(sections) {
  for (const sec of sections) {
    if (!sec.title?.trim()) {
      return "Every section must have a heading.";
    }
    const items = sec.data?.items || [];
    if (sec.type === "schedule") {
      for (let i = 0; i < items.length; i += 1) {
        if (!items[i].time?.trim() || !items[i].title?.trim()) {
          return `Enter both Time and Activity title for Schedule item #${i + 1} in "${sec.title}".`;
        }
      }
    }
    if (sec.type === "speakers") {
      for (let i = 0; i < items.length; i += 1) {
        if (!items[i].name?.trim()) {
          return `Enter Speaker name for Speaker #${i + 1} in "${sec.title}".`;
        }
      }
    }
    if (sec.type === "sponsors") {
      for (let i = 0; i < items.length; i += 1) {
        if (!items[i].name?.trim()) {
          return `Enter Sponsor name for Sponsor #${i + 1} in "${sec.title}".`;
        }
      }
    }
    if (sec.type === "faq") {
      for (let i = 0; i < items.length; i += 1) {
        if (!items[i].question?.trim() || !items[i].answer?.trim()) {
          return `Enter both Question and Answer for FAQ #${i + 1} in "${sec.title}".`;
        }
      }
    }
  }
  return "";
}

function validateImageFile(file) {
  if (!file) return "";
  if (!["image/jpeg", "image/png"].includes(file.type) || file.size > 2 * 1024 * 1024) {
    return "Choose a PNG or JPEG image up to 2 MiB.";
  }
  return "";
}

function previewStorageKey(eventId) {
  return `eventflow_preview_${eventId}`;
}

function SectionItemsEditor({
  eventId,
  section,
  onChangeSection,
  onUploadImage,
  uploadingKey,
}) {
  const data = section.data || {};
  function updateData(patch) {
    onChangeSection({ ...section, data: { ...data, ...patch } });
  }

  if (section.type === "about") {
    return (
      <div className="space-y-3">
        <Textarea
          label="Section description"
          rows={3}
          maxLength={4000}
          value={section.content}
          onChange={(e) => onChangeSection({ ...section, content: e.target.value })}
        />
        <div className="flex flex-wrap items-center gap-3">
          {data.image && (
            <img
              src={mediaUrl(eventId, data.image)}
              alt="About section"
              className="h-12 w-16 rounded border border-border object-cover"
            />
          )}
          <label className="btn btn-secondary cursor-pointer">
            {uploadingKey === `${section.id}-about` ? "Uploading…" : "Upload image"}
            <input
              type="file"
              accept="image/png,image/jpeg"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files[0];
                if (file) {
                  onUploadImage(file, "section", `${section.id}-about`, (filename) =>
                    updateData({ image: filename }),
                  );
                }
              }}
            />
          </label>
          {data.image && (
            <Button onClick={() => updateData({ image: null })}>Remove image</Button>
          )}
        </div>
      </div>
    );
  }

  if (section.type === "schedule") {
    const items = data.items || [];
    return (
      <div className="space-y-3">
        {items.map((item, idx) => (
          <div key={item.id} className="grid gap-2 rounded-lg border border-border bg-canvas p-3">
            <p className="text-xs font-semibold text-primary">Schedule Item #{idx + 1}</p>
            <div className="grid gap-2 sm:grid-cols-[9rem_1fr]">
              <Input
                label="Time"
                placeholder="e.g. 10:00 AM"
                value={item.time}
                maxLength={40}
                onChange={(e) => {
                  const next = [...items];
                  next[idx] = { ...item, time: e.target.value };
                  updateData({ items: next });
                }}
              />
              <Input
                label="Activity title"
                placeholder="e.g. Opening Keynote"
                value={item.title}
                maxLength={160}
                onChange={(e) => {
                  const next = [...items];
                  next[idx] = { ...item, title: e.target.value };
                  updateData({ items: next });
                }}
              />
            </div>
            <Input
              label="Activity description (optional)"
              placeholder="Short details about this session"
              value={item.description}
              maxLength={500}
              onChange={(e) => {
                const next = [...items];
                next[idx] = { ...item, description: e.target.value };
                updateData({ items: next });
              }}
            />
            <div className="flex justify-end">
              <Button
                onClick={() => updateData({ items: items.filter((_, i) => i !== idx) })}
              >
                Remove item
              </Button>
            </div>
          </div>
        ))}
        <Button
          onClick={() =>
            updateData({
              items: [...items, { id: newId("sch"), time: "", title: "", description: "" }],
            })
          }
        >
          <Icon name="plus" size={14} />
          Add schedule item
        </Button>
      </div>
    );
  }

  if (section.type === "speakers") {
    const items = data.items || [];
    return (
      <div className="space-y-3">
        {items.map((speaker, idx) => (
          <div key={speaker.id} className="grid gap-2 rounded-lg border border-border bg-canvas p-3">
            <p className="text-xs font-semibold text-primary">Speaker #{idx + 1}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <Input
                label="Speaker name"
                placeholder="e.g. Dr. Ananya Verma"
                value={speaker.name}
                maxLength={120}
                onChange={(e) => {
                  const next = [...items];
                  next[idx] = { ...speaker, name: e.target.value };
                  updateData({ items: next });
                }}
              />
              <Input
                label="Designation / Role"
                placeholder="e.g. CTO, CloudTech"
                value={speaker.designation}
                maxLength={120}
                onChange={(e) => {
                  const next = [...items];
                  next[idx] = { ...speaker, designation: e.target.value };
                  updateData({ items: next });
                }}
              />
            </div>
            <Textarea
              label="Short bio (optional)"
              placeholder="Brief introduction about the speaker"
              rows={2}
              maxLength={500}
              value={speaker.description}
              onChange={(e) => {
                const next = [...items];
                next[idx] = { ...speaker, description: e.target.value };
                updateData({ items: next });
              }}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {speaker.photo && (
                  <img
                    src={mediaUrl(eventId, speaker.photo)}
                    alt={speaker.name || "Speaker"}
                    className="h-10 w-10 rounded-full border border-border object-cover"
                  />
                )}
                <label className="btn btn-secondary cursor-pointer">
                  {uploadingKey === speaker.id ? "Uploading…" : "Upload photo"}
                  <input
                    type="file"
                    accept="image/png,image/jpeg"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files[0];
                      if (file) {
                        onUploadImage(file, "speaker", speaker.id, (filename) => {
                          const next = [...items];
                          next[idx] = { ...speaker, photo: filename };
                          updateData({ items: next });
                        });
                      }
                    }}
                  />
                </label>
              </div>
              <Button
                onClick={() => updateData({ items: items.filter((_, i) => i !== idx) })}
              >
                Remove speaker
              </Button>
            </div>
          </div>
        ))}
        <Button
          onClick={() =>
            updateData({
              items: [...items, { id: newId("spk"), name: "", designation: "", description: "", photo: null }],
            })
          }
        >
          <Icon name="plus" size={14} />
          Add speaker
        </Button>
      </div>
    );
  }

  if (section.type === "sponsors") {
    const items = data.items || [];
    return (
      <div className="space-y-3">
        {items.map((sponsor, idx) => (
          <div key={sponsor.id} className="grid gap-2 rounded-lg border border-border bg-canvas p-3">
            <p className="text-xs font-semibold text-primary">Sponsor #{idx + 1}</p>
            <Input
              label="Sponsor / Partner name"
              placeholder="e.g. Hero Honda / Acme Corp"
              value={sponsor.name}
              maxLength={120}
              onChange={(e) => {
                const next = [...items];
                next[idx] = { ...sponsor, name: e.target.value };
                updateData({ items: next });
              }}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {sponsor.logo && (
                  <img
                    src={mediaUrl(eventId, sponsor.logo)}
                    alt={sponsor.name || "Sponsor"}
                    className="h-9 w-9 rounded border border-border bg-white object-contain"
                  />
                )}
                <label className="btn btn-secondary cursor-pointer">
                  {uploadingKey === sponsor.id ? "Uploading…" : "Upload logo"}
                  <input
                    type="file"
                    accept="image/png,image/jpeg"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files[0];
                      if (file) {
                        onUploadImage(file, "sponsor", sponsor.id, (filename) => {
                          const next = [...items];
                          next[idx] = { ...sponsor, logo: filename };
                          updateData({ items: next });
                        });
                      }
                    }}
                  />
                </label>
              </div>
              <Button
                onClick={() => updateData({ items: items.filter((_, i) => i !== idx) })}
              >
                Remove sponsor
              </Button>
            </div>
          </div>
        ))}
        <Button
          onClick={() =>
            updateData({
              items: [...items, { id: newId("spn"), name: "", logo: null }],
            })
          }
        >
          <Icon name="plus" size={14} />
          Add sponsor
        </Button>
      </div>
    );
  }

  if (section.type === "venue") {
    return (
      <div className="grid gap-3">
        <Input
          label="Venue name"
          value={data.venue_name || ""}
          maxLength={160}
          onChange={(e) => updateData({ venue_name: e.target.value })}
        />
        <Input
          label="Address"
          value={data.address || ""}
          maxLength={300}
          onChange={(e) => updateData({ address: e.target.value })}
        />
        <Textarea
          label="Location details"
          rows={2}
          maxLength={1000}
          value={data.location_details || ""}
          onChange={(e) => updateData({ location_details: e.target.value })}
        />
        <Input
          label="Online event details"
          value={data.online_details || ""}
          maxLength={500}
          onChange={(e) => updateData({ online_details: e.target.value })}
        />
      </div>
    );
  }

  if (section.type === "faq") {
    const items = data.items || [];
    return (
      <div className="space-y-3">
        {items.map((faq, idx) => (
          <div key={faq.id} className="grid gap-2 rounded-lg border border-border bg-canvas p-3">
            <p className="text-xs font-semibold text-primary">FAQ #{idx + 1}</p>
            <Input
              label="Question"
              placeholder="e.g. Is registration free?"
              value={faq.question}
              maxLength={300}
              onChange={(e) => {
                const next = [...items];
                next[idx] = { ...faq, question: e.target.value };
                updateData({ items: next });
              }}
            />
            <Textarea
              label="Answer"
              placeholder="Write a clear answer for attendees"
              rows={2}
              maxLength={1500}
              value={faq.answer}
              onChange={(e) => {
                const next = [...items];
                next[idx] = { ...faq, answer: e.target.value };
                updateData({ items: next });
              }}
            />
            <div className="flex justify-end">
              <Button
                onClick={() => updateData({ items: items.filter((_, i) => i !== idx) })}
              >
                Remove FAQ
              </Button>
            </div>
          </div>
        ))}
        <Button
          onClick={() =>
            updateData({
              items: [...items, { id: newId("faq"), question: "", answer: "" }],
            })
          }
        >
          <Icon name="plus" size={14} />
          Add FAQ item
        </Button>
      </div>
    );
  }

  return (
    <div className="grid gap-3">
      <Input
        label="Organizer name"
        value={data.organizer_name || ""}
        maxLength={120}
        onChange={(e) => updateData({ organizer_name: e.target.value })}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <Input
          label="Contact email"
          value={data.contact_email || ""}
          maxLength={254}
          onChange={(e) => updateData({ contact_email: e.target.value })}
        />
        <Input
          label="Phone number"
          value={data.contact_phone || ""}
          maxLength={32}
          onChange={(e) => updateData({ contact_phone: e.target.value })}
        />
      </div>
      <Textarea
        label="Additional contact information"
        rows={2}
        maxLength={1000}
        value={data.additional_info || ""}
        onChange={(e) => updateData({ additional_info: e.target.value })}
      />
    </div>
  );
}

export function LandingPageBuilder() {
  const { eventId } = useParams();
  const editorRef = useRef(null);
  const [event, setEvent] = useState(null);
  const [landing, setLanding] = useState(null);
  const [registrationFields, setRegistrationFields] = useState(null);
  const [ticketState, setTicketState] = useState({ categories: null, availability: null });
  const [tab, setTab] = useState("content");
  const [openSectionId, setOpenSectionId] = useState(null);
  const [dragIndex, setDragIndex] = useState(null);
  const [dropIndex, setDropIndex] = useState(null);
  const [mobilePane, setMobilePane] = useState("editor");
  const [newHighlight, setNewHighlight] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingKey, setUploadingKey] = useState("");
  const [dirty, setDirty] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    Promise.all([
      api.get(`/events/${eventId}/landing-page`),
      api.get(`/events/${eventId}/registration-form`).catch(() => null),
      api.get(`/events/${eventId}/tickets`).catch(() => null),
    ])
      .then(([{ data }, formRes, ticketsRes]) => {
        if (!active) return;
        setEvent(data.event);
        setLanding({
          template: data.template,
          heading: data.heading,
          subheading: data.subheading,
          description: data.description,
          highlights: data.highlights || [],
          banner: data.banner,
          theme_settings: data.theme_settings,
          sections: data.sections || [],
        });
        if (formRes?.data?.fields) {
          setRegistrationFields(formRes.data.fields);
        }
        if (ticketsRes?.data?.categories) {
          setTicketState({
            categories: ticketsRes.data.categories,
            availability: ticketsRes.data.availability || null,
          });
        }
        setOpenSectionId(null);
        setDirty(false);
      })
      .catch((err) => {
        if (active) {
          setError(
            err.response?.data?.error?.message ||
              "Unable to load landing page configuration.",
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
    if (!landing || !event) return;
    try {
      sessionStorage.setItem(
        previewStorageKey(eventId),
        JSON.stringify({ event, landing, dirty }),
      );
    } catch {
      // Ignore storage quota errors cleanly
    }
  }, [eventId, event, landing, dirty]);

  function patchLanding(patch) {
    setLanding((prev) => ({ ...prev, ...patch }));
    setDirty(true);
    setNotice("");
  }

  async function uploadImage(file, kind, key, onSuccess) {
    const problem = validateImageFile(file);
    if (problem) {
      setError(problem);
      return;
    }
    const form = new FormData();
    form.append("kind", kind);
    form.append("image", file);
    setUploadingKey(key);
    setError("");
    try {
      const { data } = await api.post(
        `/events/${eventId}/landing-page/images`,
        form,
      );
      onSuccess(data.filename);
      setDirty(true);
      setNotice("");
    } catch (err) {
      setError(
        err.response?.data?.error?.message || "Could not upload image.",
      );
    } finally {
      setUploadingKey("");
    }
  }

  function moveSection(index, direction) {
    const target = index + direction;
    if (target < 0 || target >= landing.sections.length) return;
    const next = [...landing.sections];
    [next[index], next[target]] = [next[target], next[index]];
    patchLanding({ sections: next });
  }

  function reorderSections(fromIndex, toIndex) {
    if (
      fromIndex === null ||
      toIndex === null ||
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= landing.sections.length ||
      toIndex >= landing.sections.length
    ) {
      return;
    }
    const next = [...landing.sections];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    patchLanding({ sections: next });
  }

  function openEditorFor(sectionId) {
    setOpenSectionId(sectionId);
    setTimeout(() => {
      editorRef.current?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
    }, 0);
  }

  useEffect(() => {
    if (!dirty) return;
    function onBeforeUnload(e) {
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  async function saveChanges(closeEditor = false) {
    if (!landing.heading.trim() || !landing.description.trim()) {
      setError("Main page heading and event description are required.");
      return;
    }
    const sectionProblem = validateLandingSections(landing.sections || []);
    if (sectionProblem) {
      setError(sectionProblem);
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const { data } = await api.put(
        `/events/${eventId}/landing-page`,
        landing,
      );
      setLanding({
        template: data.template,
        heading: data.heading,
        subheading: data.subheading,
        description: data.description,
        highlights: data.highlights || [],
        banner: data.banner,
        theme_settings: data.theme_settings,
        sections: data.sections || [],
      });
      setDirty(false);
      if (closeEditor) setOpenSectionId(null);
      setNotice("Landing page changes saved.");
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          "Unable to save landing page changes.",
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <Card className="p-6">
        <Loading>Loading landing page builder…</Loading>
      </Card>
    );
  }

  if (!landing || !event) {
    return (
      <Card className="p-6">
        <ErrorMessage>{error || "Event not found."}</ErrorMessage>
        <Link to="/events" className="btn btn-secondary">
          Back to events
        </Link>
      </Card>
    );
  }

  const theme = landing.theme_settings;

  return (
    <>
      <PageHeading
        label="Landing page builder"
        title={event.name}
        action={
          <div className="flex flex-wrap items-center gap-2">
            {dirty && (
              <span className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">
                Unsaved changes
              </span>
            )}
            <Link
              to={`/events/${eventId}/edit`}
              onClick={(e) => {
                if (dirty && !window.confirm("You have unsaved changes. Leave this step without saving?")) {
                  e.preventDefault();
                }
              }}
              className="btn btn-secondary"
            >
              ← Event Details
            </Link>
            <Link
              to={`/events/${eventId}/preview`}
              state={{ event, landing, dirty }}
              className="btn btn-secondary"
            >
              <Icon name="eye" size={15} />
              Preview
            </Link>
            <Link
              to={`/events/${eventId}/registration-form`}
              className="btn btn-secondary"
            >
              Next: Registration Form
            </Link>
            <Button
              variant="primary"
              disabled={saving}
              onClick={() => saveChanges(false)}
            >
              {saving ? <Loading>Saving…</Loading> : "Save Changes"}
            </Button>
          </div>
        }
      >
        Customize your event page content, sections and appearance without code.
      </PageHeading>

      <WorkflowSteps activeStep={2} eventId={eventId} dirty={dirty} />

      {notice && (
        <p
          role="status"
          className="mb-4 rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-medium text-teal-900"
        >
          {notice}
        </p>
      )}
      <ErrorMessage>{error}</ErrorMessage>

      <div className="mb-4 flex gap-2 lg:hidden">
        <Button
          variant={mobilePane === "editor" ? "primary" : "secondary"}
          onClick={() => setMobilePane("editor")}
        >
          Editor
        </Button>
        <Button
          variant={mobilePane === "preview" ? "primary" : "secondary"}
          onClick={() => setMobilePane("preview")}
        >
          Live Preview
        </Button>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[0.95fr_1.05fr]">
        <div className={mobilePane === "preview" ? "hidden lg:block" : "block"}>
          <Card className="p-5">
            <div className="mb-5 flex flex-wrap gap-2 border-b border-border pb-4" role="tablist">
              {[
                ["content", "1. Page Info"],
                ["sections", `2. Sections (${landing.sections.length})`],
                ["appearance", "3. Colors & Font"],
              ].map(([key, label]) => (
                <Button
                  key={key}
                  variant={tab === key ? "primary" : "secondary"}
                  onClick={() => setTab(key)}
                >
                  {label}
                </Button>
              ))}
            </div>

            {tab === "content" && (
              <div className="space-y-4">
                <div className="space-y-2.5">
                  <label htmlFor="lp-template" className="block text-sm font-medium">
                    Template layout
                  </label>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {[
                      [
                        "conference",
                        "Conference",
                        "Full-width dark banner hero and multi-column cards",
                      ],
                      [
                        "minimal",
                        "Minimal",
                        "Light split hero and single-column editorial layout",
                      ],
                    ].map(([tplId, tplLabel, tplDesc]) => {
                      const activeTpl =
                        landing.template === tplId ||
                        (tplId === "conference" &&
                          (landing.template === "classic" || landing.template === "modern"));
                      return (
                        <button
                          key={tplId}
                          type="button"
                          aria-pressed={activeTpl}
                          onClick={() => patchLanding({ template: tplId })}
                          className={
                            "rounded-xl border p-3 text-left transition-colors " +
                            (activeTpl
                              ? "border-primary bg-teal-50/60 ring-1 ring-primary"
                              : "border-border bg-white hover:border-slate-300")
                          }
                        >
                          <div className="mb-2 flex h-10 flex-col justify-between rounded-md border border-slate-200 bg-white p-1.5">
                            {tplId === "conference" ? (
                              <>
                                <span className="block h-3.5 w-full rounded-sm bg-[#0B172A]" />
                                <span className="grid grid-cols-2 gap-1">
                                  <span className="block h-2 rounded-sm bg-slate-200" />
                                  <span className="block h-2 rounded-sm bg-slate-200" />
                                </span>
                              </>
                            ) : (
                              <span className="grid h-full grid-cols-2 items-center gap-1.5">
                                <span className="space-y-1">
                                  <span className="block h-1.5 w-3/4 rounded bg-slate-800" />
                                  <span className="block h-1.5 w-1/2 rounded bg-teal-500" />
                                </span>
                                <span className="block h-full rounded-sm bg-slate-200" />
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-semibold text-ink">{tplLabel}</p>
                          <p className="mt-0.5 text-[11px] text-muted">{tplDesc}</p>
                        </button>
                      );
                    })}
                  </div>
                  <select
                    id="lp-template"
                    className="control"
                    value={landing.template}
                    onChange={(e) => patchLanding({ template: e.target.value })}
                  >
                    <option value="conference">Conference</option>
                    <option value="minimal">Minimal</option>
                    <option value="classic">Classic Hero</option>
                    <option value="modern">Modern Split Hero</option>
                  </select>
                </div>

                <Input
                  label="Main page heading"
                  value={landing.heading}
                  maxLength={200}
                  onChange={(e) => patchLanding({ heading: e.target.value })}
                />
                <Input
                  label="Subheading"
                  value={landing.subheading}
                  maxLength={300}
                  onChange={(e) => patchLanding({ subheading: e.target.value })}
                />
                <Textarea
                  label="Event description"
                  rows={4}
                  maxLength={5000}
                  value={landing.description}
                  onChange={(e) => patchLanding({ description: e.target.value })}
                />

                <div>
                  <p className="mb-2 text-sm font-medium">Event highlights</p>
                  <div className="space-y-2">
                    {landing.highlights.map((item, idx) => (
                      <div key={idx} className="flex gap-2">
                        <input
                          aria-label={`Highlight ${idx + 1}`}
                          className="control"
                          value={item}
                          maxLength={160}
                          onChange={(e) => {
                            const next = [...landing.highlights];
                            next[idx] = e.target.value;
                            patchLanding({ highlights: next });
                          }}
                        />
                        <Button
                          onClick={() =>
                            patchLanding({
                              highlights: landing.highlights.filter((_, i) => i !== idx),
                            })
                          }
                        >
                          Remove
                        </Button>
                      </div>
                    ))}
                    <div className="flex gap-2">
                      <input
                        aria-label="New highlight"
                        className="control"
                        placeholder="Add a highlight (e.g. Free certificate)"
                        value={newHighlight}
                        maxLength={160}
                        onChange={(e) => setNewHighlight(e.target.value)}
                      />
                      <Button
                        onClick={() => {
                          if (!newHighlight.trim()) return;
                          patchLanding({
                            highlights: [...landing.highlights, newHighlight.trim()],
                          });
                          setNewHighlight("");
                        }}
                      >
                        Add
                      </Button>
                    </div>
                  </div>
                </div>

                <div className="border-t border-border pt-4">
                  <p className="mb-2 text-sm font-medium">Banner image</p>
                  <div className="flex flex-wrap items-center gap-3">
                    {landing.banner && (
                      <img
                        src={mediaUrl(eventId, landing.banner)}
                        alt="Landing page banner"
                        className="h-14 w-24 rounded border border-border object-cover"
                      />
                    )}
                    <label className="btn btn-secondary cursor-pointer">
                      {uploadingKey === "banner" ? "Uploading…" : "Upload banner"}
                      <input
                        type="file"
                        accept="image/png,image/jpeg"
                        className="sr-only"
                        onChange={(e) => {
                          const file = e.target.files[0];
                          if (file) {
                            uploadImage(file, "banner", "banner", (filename) =>
                              patchLanding({ banner: filename }),
                            );
                          }
                        }}
                      />
                    </label>
                    {landing.banner && (
                      <Button onClick={() => patchLanding({ banner: null })}>
                        Remove banner
                      </Button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-teal-50/70 p-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink">
                      Next: Add Schedule, Speakers / Guests, Sponsors &amp; FAQs
                    </p>
                    <p className="text-xs text-muted">
                      Click to pick and edit any section on your page.
                    </p>
                  </div>
                  <Button variant="primary" onClick={() => setTab("sections")}>
                    Open Sections →
                  </Button>
                </div>
              </div>
            )}

            {tab === "sections" && (() => {
              const activeIndex = landing.sections.findIndex(
                (s) => s.id === openSectionId,
              );
              const activeSection =
                activeIndex >= 0 ? landing.sections[activeIndex] : null;
              return (
                <div className="space-y-4">
                  <div className="rounded-xl border border-border bg-canvas p-3.5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                      Select a section to fill or edit
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {SECTION_CATALOG.map(([value, label]) => {
                        const existing = landing.sections.find(
                          (s) => s.type === value,
                        );
                        const isSelected = activeSection?.type === value;
                        return (
                          <button
                            key={value}
                            type="button"
                            onClick={() => {
                              if (existing) {
                                openEditorFor(existing.id);
                              } else {
                                const created = createEmptySection(value, event);
                                patchLanding({
                                  sections: [...landing.sections, created],
                                });
                                openEditorFor(created.id);
                              }
                            }}
                            className={
                              "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors " +
                              (isSelected
                                ? "border-primary bg-primary text-white"
                                : existing
                                  ? "border-teal-300 bg-teal-50 text-primary hover:border-primary"
                                  : "border-border bg-white text-ink hover:border-primary hover:bg-teal-50")
                            }
                          >
                            <span>{existing ? label : `+ ${label}`}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {activeSection && (() => {
                    const [, typeLabel, typeDesc] = sectionMeta(activeSection.type);
                    return (
                      <div
                        ref={editorRef}
                        className="space-y-4 rounded-xl border-2 border-primary/40 bg-white p-4 shadow-sm"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="rounded-full bg-primary px-2.5 py-0.5 text-xs font-semibold text-white">
                                {typeLabel}
                              </span>
                              <span className="text-xs font-medium text-muted">
                                Section editor
                              </span>
                            </div>
                            <p className="mt-1.5 text-xs text-muted">{typeDesc}</p>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <Button
                              onClick={() => {
                                const extra = createEmptySection(
                                  activeSection.type,
                                  event,
                                );
                                patchLanding({
                                  sections: [...landing.sections, extra],
                                });
                                openEditorFor(extra.id);
                              }}
                            >
                              + Add another
                            </Button>
                            <Button onClick={() => setOpenSectionId(null)}>
                              Close
                            </Button>
                          </div>
                        </div>

                        <Input
                          label="Section main heading (shown on event page)"
                          hint="Rename if needed (for example: Featured Sponsors or Meet Our Speakers)."
                          value={activeSection.title}
                          maxLength={160}
                          onChange={(e) => {
                            const next = [...landing.sections];
                            next[activeIndex] = {
                              ...activeSection,
                              title: e.target.value,
                            };
                            patchLanding({ sections: next });
                          }}
                        />

                        <SectionItemsEditor
                          eventId={eventId}
                          section={activeSection}
                          uploadingKey={uploadingKey}
                          onUploadImage={uploadImage}
                          onChangeSection={(updated) => {
                            const next = [...landing.sections];
                            next[activeIndex] = updated;
                            patchLanding({ sections: next });
                          }}
                        />

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                          <Button
                            onClick={() => {
                              patchLanding({
                                sections: landing.sections.filter(
                                  (item) => item.id !== activeSection.id,
                                ),
                              });
                              setOpenSectionId(null);
                            }}
                          >
                            Remove section
                          </Button>
                          <Button
                            variant="primary"
                            disabled={saving}
                            onClick={() => saveChanges(true)}
                          >
                            {saving ? <Loading>Saving…</Loading> : "Save Section"}
                          </Button>
                        </div>
                      </div>
                    );
                  })()}

                  <div className="rounded-xl border border-border bg-white p-4">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-ink">
                          Page section order
                        </p>
                        <p className="text-xs text-muted">
                          Use Up / Down to change the order shown on your page.
                        </p>
                      </div>
                      {dirty && (
                        <Button
                          variant="primary"
                          disabled={saving}
                          onClick={() => saveChanges(false)}
                        >
                          {saving ? <Loading>Saving…</Loading> : "Save Order"}
                        </Button>
                      )}
                    </div>

                    {landing.sections.length === 0 ? (
                      <p className="py-4 text-center text-sm text-muted">
                        No sections added yet. Click any section button above to start.
                      </p>
                    ) : (
                      <ol className="space-y-2">
                        {landing.sections.map((section, idx) => {
                          const [, typeLabel] = sectionMeta(section.type);
                          const summary = sectionSummary(section);
                          const isEditing = openSectionId === section.id;
                          const isDragging = dragIndex === idx;
                          const isDropTarget = dropIndex === idx && dragIndex !== idx;
                          return (
                            <li
                              key={section.id}
                              draggable
                              onDragStart={(e) => {
                                setDragIndex(idx);
                                setDropIndex(idx);
                                e.dataTransfer?.setData("text/plain", String(idx));
                              }}
                              onDragOver={(e) => {
                                e.preventDefault();
                                if (dropIndex !== idx) setDropIndex(idx);
                              }}
                              onDrop={(e) => {
                                e.preventDefault();
                                reorderSections(dragIndex, idx);
                                setDragIndex(null);
                                setDropIndex(null);
                              }}
                              onDragEnd={() => {
                                setDragIndex(null);
                                setDropIndex(null);
                              }}
                              className={
                                "flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2.5 transition-all " +
                                (isDragging
                                  ? "border-dashed border-primary opacity-55"
                                  : isDropTarget
                                    ? "border-primary bg-teal-50/70 ring-2 ring-primary/40"
                                    : isEditing
                                      ? "border-primary bg-teal-50/50"
                                      : "border-border bg-canvas")
                              }
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    aria-label={`Drag handle for ${section.title}`}
                                    title="Drag to reorder section"
                                    className="cursor-grab select-none rounded px-1 text-sm font-bold text-muted hover:text-ink"
                                  >
                                    ⋮⋮
                                  </span>
                                  <span className="text-xs font-semibold text-muted">
                                    #{idx + 1}
                                  </span>
                                  <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-primary border border-teal-200">
                                    {typeLabel}
                                  </span>
                                  <span className="truncate text-sm font-semibold text-ink">
                                    {section.title}
                                  </span>
                                </div>
                                {summary && (
                                  <p className="mt-0.5 pl-6 text-xs text-muted">
                                    {summary}
                                  </p>
                                )}
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                <Button
                                  onClick={() => openEditorFor(section.id)}
                                >
                                  Edit
                                </Button>
                                <Button
                                  disabled={idx === 0}
                                  aria-label={`Move ${section.title} up`}
                                  onClick={() => moveSection(idx, -1)}
                                >
                                  Up
                                </Button>
                                <Button
                                  disabled={idx === landing.sections.length - 1}
                                  aria-label={`Move ${section.title} down`}
                                  onClick={() => moveSection(idx, 1)}
                                >
                                  Down
                                </Button>
                                <Button
                                  aria-label={`Remove ${section.title}`}
                                  onClick={() => {
                                    if (openSectionId === section.id) {
                                      setOpenSectionId(null);
                                    }
                                    patchLanding({
                                      sections: landing.sections.filter(
                                        (item) => item.id !== section.id,
                                      ),
                                    });
                                  }}
                                >
                                  Remove
                                </Button>
                              </div>
                            </li>
                          );
                        })}
                      </ol>
                    )}
                  </div>

                  <div className="flex justify-end pt-1">
                    <Button onClick={() => setTab("appearance")}>
                      Next: Colors &amp; Font →
                    </Button>
                  </div>
                </div>
              );
            })()}

            {tab === "appearance" && (
              <div className="space-y-5">
                <div>
                  <p className="mb-2 text-sm font-medium">Quick theme presets</p>
                  <div className="flex flex-wrap gap-2">
                    {THEME_PRESETS.map((preset) => (
                      <Button
                        key={preset.label}
                        onClick={() =>
                          patchLanding({
                            theme_settings: {
                              ...theme,
                              primary_color: preset.primary_color,
                              background_color: preset.background_color,
                              text_color: preset.text_color,
                            },
                          })
                        }
                      >
                        {preset.label}
                      </Button>
                    ))}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  {[
                    ["primary_color", "Primary color"],
                    ["background_color", "Background color"],
                    ["text_color", "Text color"],
                  ].map(([key, label]) => (
                    <div key={key}>
                      <label htmlFor={`color-${key}`} className="mb-1.5 block text-sm font-medium">
                        {label}
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          id={`color-${key}`}
                          type="color"
                          value={theme[key]}
                          onChange={(e) =>
                            patchLanding({
                              theme_settings: { ...theme, [key]: e.target.value.toUpperCase() },
                            })
                          }
                          className="h-10 w-12 cursor-pointer rounded border border-border bg-white p-1"
                        />
                        <input
                          aria-label={`${label} hex`}
                          className="control font-mono text-xs"
                          value={theme[key]}
                          maxLength={7}
                          onChange={(e) =>
                            patchLanding({
                              theme_settings: { ...theme, [key]: e.target.value },
                            })
                          }
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="lp-font" className="mb-1.5 block text-sm font-medium">
                      Font family
                    </label>
                    <select
                      id="lp-font"
                      className="control"
                      value={theme.font_family}
                      onChange={(e) =>
                        patchLanding({
                          theme_settings: { ...theme, font_family: e.target.value },
                        })
                      }
                    >
                      <option value="sans">Modern Sans-serif</option>
                      <option value="serif">Editorial Serif</option>
                      <option value="mono">Technical Monospace</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="lp-surface" className="mb-1.5 block text-sm font-medium">
                      Section appearance
                    </label>
                    <select
                      id="lp-surface"
                      className="control"
                      value={theme.surface_style}
                      onChange={(e) =>
                        patchLanding({
                          theme_settings: { ...theme, surface_style: e.target.value },
                        })
                      }
                    >
                      <option value="clean">Clean cards</option>
                      <option value="tinted">Subtle tinted panels</option>
                    </select>
                  </div>
                </div>
              </div>
            )}
          </Card>
        </div>

        <div
          className={
            (mobilePane === "editor" ? "hidden lg:block" : "block") +
            " lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto lg:pr-1"
          }
        >
          <div className="mb-2 flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted">
            <span>Live preview</span>
            <span>{theme.font_family} · {landing.template}</span>
          </div>
          <LandingPageRenderer
            event={event}
            landing={landing}
            compact
            registrationFields={registrationFields}
            ticketCategories={ticketState.categories}
            availability={ticketState.availability}
          />
        </div>
      </div>

      <EventStepFooter
        eventId={eventId}
        prevTo={`/events/${eventId}/edit`}
        prevLabel="Previous: Event Details"
        nextTo={`/events/${eventId}/registration-form`}
        nextLabel="Next: Registration Form"
        dirty={dirty}
      />
    </>
  );
}

export function LandingPagePreview() {
  const { eventId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [data, setData] = useState(() => {
    if (location.state?.landing && location.state?.event) {
      return {
        event: location.state.event,
        landing: location.state.landing,
        unsaved: Boolean(location.state.dirty),
      };
    }
    try {
      const cached = sessionStorage.getItem(previewStorageKey(eventId));
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed?.event && parsed?.landing) {
          return {
            event: parsed.event,
            landing: parsed.landing,
            unsaved: Boolean(parsed.dirty),
          };
        }
      }
    } catch {
      // Fall back to API
    }
    return null;
  });
  const hasInitial = useRef(Boolean(data));
  const [loading, setLoading] = useState(!hasInitial.current);
  const [registrationFields, setRegistrationFields] = useState(null);
  const [ticketState, setTicketState] = useState({ categories: null, availability: null });
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    if (!hasInitial.current) setLoading(true);
    Promise.all([
      api.get(`/events/${eventId}/landing-page`),
      api.get(`/events/${eventId}/registration-form`).catch(() => null),
      api.get(`/events/${eventId}/tickets`).catch(() => null),
    ])
      .then(([{ data: res }, formRes, ticketsRes]) => {
        if (!active) return;
        setData((prev) =>
          prev?.unsaved
            ? { ...prev, event: res.event }
            : {
                event: res.event,
                landing: {
                  template: res.template,
                  heading: res.heading,
                  subheading: res.subheading,
                  description: res.description,
                  highlights: res.highlights || [],
                  banner: res.banner,
                  theme_settings: res.theme_settings,
                  sections: res.sections || [],
                },
                unsaved: false,
              },
        );
        if (formRes?.data?.fields) {
          setRegistrationFields(formRes.data.fields);
        }
        if (ticketsRes?.data?.categories) {
          setTicketState({
            categories: ticketsRes.data.categories,
            availability: ticketsRes.data.availability || null,
          });
        }
      })
      .catch((err) => {
        if (!active) return;
        if (err.response?.status === 401) {
          navigate("/login", { replace: true });
        } else {
          setError(
            err.response?.data?.error?.message ||
              "Unable to load draft preview.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [eventId, navigate]);

  if (loading && !data) {
    return (
      <div className="mx-auto max-w-2xl p-8">
        <Card className="p-6">
          <Loading>Loading full-page preview…</Loading>
        </Card>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-2xl p-8">
        <Card className="p-6">
          <ErrorMessage>{error || "Preview unavailable."}</ErrorMessage>
          <Link to={`/events/${eventId}/landing-page`} className="btn btn-secondary">
            Back to builder
          </Link>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <div className="border-b border-border bg-slate-900 px-4 py-2.5 text-white sm:px-6">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-teal-500/20 px-3 py-1 text-xs font-semibold text-teal-200">
              Owner Draft Preview
            </span>
            {data.unsaved && (
              <span className="rounded-full bg-amber-400/20 px-3 py-1 text-xs font-medium text-amber-200">
                Showing unsaved edits
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              to={`/events/${eventId}`}
              className="rounded-lg border border-white/20 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10"
            >
              Event details
            </Link>
            <Link
              to={`/events/${eventId}/landing-page`}
              className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-500"
            >
              Back to builder
            </Link>
          </div>
        </div>
      </div>

      <LandingPageRenderer
        event={data.event}
        landing={data.landing}
        registrationFields={registrationFields}
        ticketCategories={ticketState.categories}
        availability={ticketState.availability}
      />
    </div>
  );
}
