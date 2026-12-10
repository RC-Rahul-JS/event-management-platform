import { useState } from "react";
import { DynamicRegistrationForm } from "./DynamicRegistrationForm";
import { Icon } from "./Icon";

const FONT_MAP = {
  sans: 'Inter, "Segoe UI", system-ui, sans-serif',
  serif: 'Georgia, Cambria, "Times New Roman", serif',
  mono: '"Cascadia Code", Consolas, ui-monospace, monospace',
};

const SECTION_EYEBROWS = {
  about: "About the event",
  schedule: "Event schedule",
  speakers: "Speakers & guests",
  sponsors: "Our sponsors",
  venue: "Venue details",
  faq: "FAQs",
  contact: "Contact information",
};

function formatTime(value) {
  return value ? value.slice(0, 5) : "";
}

export function mediaUrl(eventId, filename, publicSlug = null) {
  if (!filename) return "";
  if (publicSlug) {
    return `/api/public/events/${encodeURIComponent(publicSlug)}/images/${filename}`;
  }
  if (!eventId) return "";
  return `/api/events/${eventId}/landing-page/images/${filename}`;
}

export function galleryMediaUrl(eventId, filename, publicSlug = null) {
  if (!filename) return "";
  if (publicSlug) {
    return `/api/public/events/${encodeURIComponent(publicSlug)}/images/${filename}`;
  }
  if (!eventId) return "";
  return `/api/events/${eventId}/gallery/${filename}`;
}

function safeVideoEmbed(rawUrl) {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    if (!["http:", "https:"].includes(parsed.protocol)) return null;
    const host = parsed.hostname.replace(/^www\./, "").toLowerCase();
    if (host === "youtube.com" || host === "m.youtube.com") {
      const vid = parsed.searchParams.get("v");
      if (vid && /^[a-zA-Z0-9_-]{6,20}$/.test(vid)) {
        return `https://www.youtube.com/embed/${vid}`;
      }
      const parts = parsed.pathname.split("/").filter(Boolean);
      if ((parts[0] === "embed" || parts[0] === "shorts") && parts[1] && /^[a-zA-Z0-9_-]{6,20}$/.test(parts[1])) {
        return `https://www.youtube.com/embed/${parts[1]}`;
      }
    }
    if (host === "youtu.be") {
      const vid = parsed.pathname.split("/").filter(Boolean)[0];
      if (vid && /^[a-zA-Z0-9_-]{6,20}$/.test(vid)) {
        return `https://www.youtube.com/embed/${vid}`;
      }
    }
    if (host === "vimeo.com") {
      const vid = parsed.pathname.split("/").filter(Boolean)[0];
      if (vid && /^\d{4,15}$/.test(vid)) {
        return `https://player.vimeo.com/video/${vid}`;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function FaqAccordion({ items, primaryColor }) {
  const [openId, setOpenId] = useState(items[0]?.id || null);
  if (items.length === 0) {
    return <p className="text-xs text-slate-500">No FAQ items configured yet.</p>;
  }
  return (
    <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
      {items.map((faq) => {
        const expanded = openId === faq.id;
        return (
          <div key={faq.id}>
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => setOpenId(expanded ? null : faq.id)}
              className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-xs font-semibold text-slate-900 hover:bg-slate-50 sm:text-sm"
            >
              <span>{faq.question}</span>
              <span
                aria-hidden="true"
                className="shrink-0 text-sm font-bold"
                style={{ color: primaryColor }}
              >
                {expanded ? "−" : "+"}
              </span>
            </button>
            {expanded && (
              <div className="border-t border-slate-100 px-3.5 py-2.5 whitespace-pre-line text-xs leading-5 text-slate-600">
                {faq.answer}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function SectionHeading({ eyebrow, title, primaryColor }) {
  return (
    <div className="mb-3 flex items-center gap-2.5">
      <span
        aria-hidden="true"
        className="h-5 w-1 rounded-full"
        style={{ backgroundColor: primaryColor }}
      />
      <div className="min-w-0">
        <p
          className="text-[10px] font-bold uppercase tracking-[0.14em]"
          style={{ color: primaryColor }}
        >
          {eyebrow}
        </p>
        <h2 className="text-lg font-bold leading-snug tracking-tight sm:text-xl">
          {title}
        </h2>
      </div>
    </div>
  );
}

function RenderSection({
  eventId,
  publicSlug,
  section,
  primaryColor,
  surfaceStyle,
}) {
  const data = section.data || {};
  const eyebrow = SECTION_EYEBROWS[section.type] || section.type;
  const isWide =
    section.type === "about" ||
    section.type === "sponsors" ||
    section.type === "speakers" ||
    section.type === "schedule";

  const cardSurface =
    surfaceStyle === "tinted"
      ? "rounded-xl border border-slate-200/80 bg-slate-100/75 p-4 sm:p-5"
      : "rounded-xl border border-slate-200/90 bg-white/95 p-4 shadow-sm sm:p-5";

  const scheduleItems = (data.items || []).filter(
    (i) => i.time?.trim() || i.title?.trim(),
  );
  const speakerItems = (data.items || []).filter((i) => i.name?.trim());
  const sponsorItems = (data.items || []).filter((i) => i.name?.trim());
  const faqItems = (data.items || []).filter(
    (i) => i.question?.trim() || i.answer?.trim(),
  );

  if (section.type === "about") {
    return (
      <section className={`${cardSurface} ${isWide ? "md:col-span-2" : ""}`}>
        <div className={data.image ? "grid items-center gap-4 md:grid-cols-[1.3fr_0.7fr]" : ""}>
          <div>
            <SectionHeading
              eyebrow={eyebrow}
              title={section.title}
              primaryColor={primaryColor}
            />
            {section.content && (
              <p className="whitespace-pre-line text-sm leading-6 opacity-85">
                {section.content}
              </p>
            )}
          </div>
          {data.image && (
            <img
              src={mediaUrl(eventId, data.image, publicSlug)}
              alt={section.title}
              className="max-h-44 w-full rounded-xl border border-slate-200 object-cover"
            />
          )}
        </div>
      </section>
    );
  }

  if (section.type === "schedule") {
    return (
      <section className={`${cardSurface} md:col-span-2`}>
        <SectionHeading
          eyebrow={eyebrow}
          title={section.title}
          primaryColor={primaryColor}
        />
        {scheduleItems.length === 0 ? (
          <p className="text-xs text-slate-500">
            Add session timings and titles in the builder.
          </p>
        ) : (
          <ol
            className="grid gap-3 border-l-2 pl-4 sm:grid-cols-2"
            style={{ borderColor: primaryColor }}
          >
            {scheduleItems.map((item) => (
              <li
                key={item.id}
                className="relative rounded-lg bg-slate-50/90 px-3 py-2.5 ring-1 ring-slate-200/70"
              >
                <span
                  className="inline-block rounded px-2 py-0.5 text-[10px] font-bold uppercase text-white"
                  style={{ backgroundColor: primaryColor }}
                >
                  {item.time || "TBA"}
                </span>
                <h3 className="mt-1 text-sm font-bold text-slate-900">
                  {item.title || "Untitled session"}
                </h3>
                {item.description && (
                  <p className="mt-0.5 text-xs leading-5 text-slate-600">
                    {item.description}
                  </p>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>
    );
  }

  if (section.type === "speakers") {
    return (
      <section className={`${cardSurface} md:col-span-2`}>
        <SectionHeading
          eyebrow={eyebrow}
          title={section.title}
          primaryColor={primaryColor}
        />
        {speakerItems.length === 0 ? (
          <p className="text-xs text-slate-500">No speakers added yet.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {speakerItems.map((speaker) => (
              <article
                key={speaker.id}
                className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
              >
                {speaker.photo ? (
                  <img
                    src={mediaUrl(eventId, speaker.photo, publicSlug)}
                    alt={speaker.name}
                    className="h-12 w-12 shrink-0 rounded-xl border border-slate-200 object-cover"
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className="grid h-12 w-12 shrink-0 place-items-center rounded-xl text-xs font-bold text-white"
                    style={{ backgroundColor: primaryColor }}
                  >
                    {speaker.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900">
                    {speaker.name}
                  </h3>
                  {speaker.designation && (
                    <p
                      className="text-xs font-semibold"
                      style={{ color: primaryColor }}
                    >
                      {speaker.designation}
                    </p>
                  )}
                  {speaker.description && (
                    <p className="mt-1 text-xs leading-5 text-slate-600">
                      {speaker.description}
                    </p>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    );
  }

  if (section.type === "sponsors") {
    return (
      <section
        className="rounded-xl border border-slate-200/80 p-4 sm:p-5 md:col-span-2"
        style={{ backgroundColor: `${primaryColor}10` }}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p
              className="text-[10px] font-bold uppercase tracking-[0.14em]"
              style={{ color: primaryColor }}
            >
              {eyebrow}
            </p>
            <h2 className="text-lg font-bold tracking-tight sm:text-xl">
              {section.title}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {sponsorItems.length === 0 ? (
              <p className="text-xs text-slate-500">No sponsors added yet.</p>
            ) : (
              sponsorItems.map((sponsor) => (
                <div
                  key={sponsor.id}
                  className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-2 shadow-sm"
                >
                  {sponsor.logo && (
                    <img
                      src={mediaUrl(eventId, sponsor.logo, publicSlug)}
                      alt={`${sponsor.name} logo`}
                      className="h-7 w-7 shrink-0 rounded object-contain"
                    />
                  )}
                  <span className="text-xs font-bold text-slate-900 sm:text-sm">
                    {sponsor.name}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </section>
    );
  }

  if (section.type === "venue") {
    return (
      <section className={cardSurface}>
        <SectionHeading
          eyebrow={eyebrow}
          title={section.title}
          primaryColor={primaryColor}
        />
        <div className="space-y-2 text-xs sm:text-sm">
          {data.venue_name && (
            <div className="flex items-start gap-2.5">
              <Icon name="mapPin" size={16} className="mt-0.5 shrink-0 text-slate-500" />
              <div>
                <p className="font-bold text-slate-900">{data.venue_name}</p>
                {data.address && data.address !== data.venue_name && (
                  <p className="text-xs text-slate-600">{data.address}</p>
                )}
              </div>
            </div>
          )}
          {!data.venue_name && data.address && (
            <p className="text-slate-700">{data.address}</p>
          )}
          {data.location_details && (
            <p className="whitespace-pre-line text-xs leading-5 text-slate-600">
              {data.location_details}
            </p>
          )}
          {data.online_details && (
            <p className="flex items-start gap-2 break-words pt-1 text-xs font-medium text-slate-800">
              <Icon name="globe" size={15} className="mt-0.5 shrink-0 text-slate-500" />
              <span>{data.online_details}</span>
            </p>
          )}
        </div>
      </section>
    );
  }

  if (section.type === "faq") {
    return (
      <section className={cardSurface}>
        <SectionHeading
          eyebrow={eyebrow}
          title={section.title}
          primaryColor={primaryColor}
        />
        <FaqAccordion items={faqItems} primaryColor={primaryColor} />
      </section>
    );
  }

  return (
    <section className={cardSurface}>
      <SectionHeading
        eyebrow={eyebrow}
        title={section.title}
        primaryColor={primaryColor}
      />
      <div className="space-y-2 text-xs sm:text-sm">
        {data.organizer_name && (
          <p className="flex items-center gap-2 font-bold text-slate-900">
            <Icon name="building" size={15} className="shrink-0 text-slate-500" />
            <span>{data.organizer_name}</span>
          </p>
        )}
        {data.contact_email && (
          <p className="flex items-center gap-2 break-all text-slate-700">
            <Icon name="mail" size={15} className="shrink-0 text-slate-500" />
            <span>{data.contact_email}</span>
          </p>
        )}
        {data.contact_phone && (
          <p className="flex items-center gap-2 text-slate-700">
            <Icon name="phone" size={15} className="shrink-0 text-slate-500" />
            <span>{data.contact_phone}</span>
          </p>
        )}
        {data.additional_info && (
          <p className="whitespace-pre-line pt-1 text-xs leading-5 text-slate-600">
            {data.additional_info}
          </p>
        )}
      </div>
    </section>
  );
}

export function LandingPageRenderer({
  event,
  landing,
  compact = false,
  registrationFields = null,
  ticketCategories = null,
  availability = null,
  publicSlug = null,
  submitting = false,
  submitError = "",
  onRegisterSubmit = null,
}) {
  const [chosenCategoryId, setChosenCategoryId] = useState(null);

  const theme = landing.theme_settings || {
    primary_color: "#0D9488",
    background_color: "#F8FAFC",
    text_color: "#0F172A",
    font_family: "sans",
    surface_style: "clean",
  };
  const primaryColor = theme.primary_color || "#0D9488";
  const backgroundColor = theme.background_color || "#F8FAFC";
  const textColor = theme.text_color || "#0F172A";
  const fontFamily = FONT_MAP[theme.font_family] || FONT_MAP.sans;

  const bannerSrc = mediaUrl(event?.id, landing.banner, publicSlug);
  const eventLogoSrc = event?.has_logo
    ? publicSlug
      ? `/api/public/events/${encodeURIComponent(publicSlug)}/logo`
      : `/api/events/${event.id}/logo`
    : "";
  const isModern = landing.template === "modern";
  const isMinimal = landing.template === "minimal";
  const sections = landing.sections || [];
  const galleryImages = Array.isArray(event?.gallery_images)
    ? event.gallery_images
    : [];
  const promoVideoUrl = event?.promo_video_url || "";
  const embedSrc = safeVideoEmbed(promoVideoUrl);
  const hasMediaSection = galleryImages.length > 0 || Boolean(promoVideoUrl);

  const hasTickets = Array.isArray(ticketCategories) && ticketCategories.length > 0;
  const isPublic = Boolean(publicSlug);
  const canRegister = availability ? Boolean(availability.accepting_registrations) : true;
  const availableCategories = hasTickets
    ? ticketCategories.filter((c) => c.available && canRegister)
    : [];
  const selectedCategory =
    availableCategories.find((c) => c.id === chosenCategoryId) ||
    availableCategories[0] ||
    null;

  const contactSection = sections.find((s) => s.type === "contact")?.data;
  const footerEmail = contactSection?.contact_email || event?.contact_email || "";
  const footerPhone = contactSection?.contact_phone || event?.contact_phone || "";

  const containerClass = compact
    ? "mx-auto w-full px-4"
    : isMinimal
      ? "mx-auto w-full max-w-4xl px-4 sm:px-6"
      : "mx-auto w-full max-w-[1200px] px-4 sm:px-6 lg:px-8";

  return (
    <div
      className="relative isolate w-full overflow-x-hidden"
      style={{
        backgroundColor,
        color: textColor,
        fontFamily,
      }}
    >
      {/* Clean Minimal Top Bar (Brand + Register CTA only) */}
      <header className="border-b border-slate-200/80 bg-white/95 backdrop-blur-sm">
        <div
          className={`${containerClass} flex min-h-14 items-center justify-between gap-3 py-2`}
        >
          <div className="flex min-w-0 items-center gap-2.5 text-slate-900">
            {eventLogoSrc ? (
              <img
                src={eventLogoSrc}
                alt=""
                className="h-8 w-8 shrink-0 rounded-lg border border-slate-200 object-contain"
              />
            ) : (
              <span
                aria-hidden="true"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-xs font-bold text-white"
                style={{ backgroundColor: primaryColor }}
              >
                {(event?.name || landing.heading || "E").slice(0, 1).toUpperCase()}
              </span>
            )}
            <span className="truncate text-sm font-bold tracking-tight sm:text-base">
              {event?.name || landing.heading}
            </span>
          </div>

          <a
            href="#lp-register"
            className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold text-white shadow-sm"
            style={{ backgroundColor: primaryColor }}
          >
            Register Now →
          </a>
        </div>
      </header>

      {/* Hero: Minimal light split layout OR Conference full-width navy banner */}
      {isMinimal ? (
        <section
          id="lp-hero"
          data-template="minimal"
          className="border-b border-slate-200 bg-white"
        >
          <div
            className={`${containerClass} ${
              compact ? "py-6" : "py-8 sm:py-12"
            } grid items-center gap-6 ${bannerSrc && !compact ? "md:grid-cols-[1.15fr_0.85fr]" : ""}`}
          >
            <div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em]">
                {event?.category && (
                  <span style={{ color: primaryColor }}>{event.category}</span>
                )}
                {event?.event_type && (
                  <span className="rounded-full border border-slate-200 px-2.5 py-0.5 capitalize text-slate-600">
                    {event.event_type}
                  </span>
                )}
              </div>

              <h1
                className={
                  compact
                    ? "mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl"
                    : "mt-2.5 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl"
                }
              >
                {landing.heading}
              </h1>

              {landing.subheading && (
                <p className="mt-1.5 text-sm font-medium text-slate-600 sm:text-base">
                  {landing.subheading}
                </p>
              )}

              {landing.description && (
                <p className="mt-3 whitespace-pre-line text-sm leading-6 text-slate-600">
                  {landing.description}
                </p>
              )}

              <div className="mt-4 flex flex-wrap items-center gap-2.5 text-xs text-slate-700">
                {event && (
                  <>
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5">
                      <Icon name="calendar" size={14} />
                      {event.event_date} · {formatTime(event.start_time)}–
                      {formatTime(event.end_time)}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5">
                      <Icon
                        name={event.event_type === "online" ? "globe" : "mapPin"}
                        size={14}
                      />
                      {event.event_type === "online"
                        ? "Online Event"
                        : event.venue || "Venue announced"}
                    </span>
                  </>
                )}
                <a
                  href="#lp-register"
                  className="inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 font-semibold text-white shadow-sm"
                  style={{ backgroundColor: primaryColor }}
                >
                  Register for Free →
                </a>
              </div>

              {(landing.highlights || []).length > 0 && (
                <ul className="mt-4 flex flex-wrap gap-2">
                  {landing.highlights.map((item, idx) => (
                    <li
                      key={`${idx}-${item}`}
                      className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-medium text-slate-700"
                    >
                      {item}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {bannerSrc && (
              <img
                src={bannerSrc}
                alt={landing.heading || event?.name || "Event banner"}
                className="h-44 w-full rounded-2xl border border-slate-200 object-cover shadow-sm sm:h-56"
              />
            )}
          </div>
        </section>
      ) : (
        <section
          id="lp-hero"
          data-template="conference"
          className="relative isolate overflow-hidden bg-[#0B172A] text-white"
        >
          {bannerSrc && !isModern && (
            <img
              src={bannerSrc}
              alt={landing.heading || event?.name || "Event banner"}
              className="absolute inset-0 -z-20 h-full w-full object-cover"
            />
          )}
          <div
            aria-hidden="true"
            className="absolute inset-0 -z-10"
            style={{
              background:
                bannerSrc && !isModern
                  ? `linear-gradient(95deg, rgba(11,23,42,0.92) 0%, rgba(11,23,42,0.75) 55%, rgba(11,23,42,0.48) 100%), radial-gradient(circle at bottom left, ${primaryColor}55 0%, transparent 55%)`
                  : `radial-gradient(circle at top right, ${primaryColor}55 0%, transparent 55%), linear-gradient(135deg, #0B172A 0%, #102A43 100%)`,
            }}
          />

          <div
            className={`${containerClass} ${
              compact ? "py-6" : "py-8 sm:py-11"
            } grid items-center gap-6 ${
              isModern && bannerSrc && !compact ? "lg:grid-cols-[1.2fr_0.8fr]" : ""
            }`}
          >
            <div>
              <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em]">
                {event?.category && (
                  <span
                    className="rounded-full px-2.5 py-0.5 text-white"
                    style={{ backgroundColor: primaryColor }}
                  >
                    {event.category}
                  </span>
                )}
                {event?.event_type && (
                  <span className="rounded-full border border-white/25 px-2.5 py-0.5 capitalize">
                    {event.event_type}
                  </span>
                )}
              </div>

              <h1
                className={
                  compact
                    ? "mt-2.5 text-2xl font-extrabold tracking-tight sm:text-3xl"
                    : "mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl"
                }
              >
                {landing.heading}
              </h1>

              {landing.subheading && (
                <p className="mt-1.5 max-w-2xl text-sm text-slate-200 sm:text-base">
                  {landing.subheading}
                </p>
              )}

              {landing.description && (
                <p className="mt-2.5 max-w-3xl whitespace-pre-line text-xs leading-5 text-slate-300 sm:text-sm sm:leading-6">
                  {landing.description}
                </p>
              )}

              <div className="mt-4 flex flex-wrap items-center gap-2.5 text-xs text-slate-100">
                {event && (
                  <>
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 backdrop-blur-sm">
                      <Icon name="calendar" size={14} />
                      {event.event_date} · {formatTime(event.start_time)}–
                      {formatTime(event.end_time)}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 backdrop-blur-sm">
                      <Icon
                        name={event.event_type === "online" ? "globe" : "mapPin"}
                        size={14}
                      />
                      {event.event_type === "online"
                        ? "Online Event"
                        : event.venue || "Venue announced"}
                    </span>
                  </>
                )}
                <a
                  href="#lp-register"
                  className="inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 font-bold text-slate-950 shadow-sm"
                  style={{ backgroundColor: "#2DD4BF" }}
                >
                  Register for Free →
                </a>
              </div>

              {(landing.highlights || []).length > 0 && (
                <ul className="mt-4 flex flex-wrap gap-2">
                  {landing.highlights.map((item, idx) => (
                    <li
                      key={`${idx}-${item}`}
                      className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold text-white"
                    >
                      {item}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {isModern && bannerSrc && (
              <img
                src={bannerSrc}
                alt={landing.heading || event?.name || "Event banner"}
                className="h-44 w-full rounded-xl border border-white/20 object-cover shadow-lg lg:h-56"
              />
            )}
          </div>
        </section>
      )}

      {/* Responsive Content Sections (Single column editorial in Minimal, 2-col grid in Conference) */}
      <main
        className={`${containerClass} ${
          compact ? "py-5" : "py-6 sm:py-8"
        }`}
      >
        <div
          className={
            isMinimal
              ? "grid items-start gap-5"
              : "grid items-start gap-4 md:grid-cols-2"
          }
        >
          {sections.map((section) => (
            <RenderSection
              key={section.id}
              eventId={event?.id}
              publicSlug={publicSlug}
              section={section}
              primaryColor={primaryColor}
              surfaceStyle={theme.surface_style}
            />
          ))}

          {hasMediaSection && (
            <section
              id="lp-media"
              aria-label="Event media gallery and video"
              className={`rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 ${isMinimal ? "" : "md:col-span-2"}`}
            >
              <SectionHeading
                eyebrow="Event Media"
                title="Gallery & Promotional Video"
                primaryColor={primaryColor}
              />
              {promoVideoUrl && (
                <div className="mb-4">
                  {embedSrc ? (
                    <div className="aspect-video w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
                      <iframe
                        src={embedSrc}
                        title={`${event?.name || "Event"} promotional video`}
                        className="h-full w-full"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    </div>
                  ) : (
                    <a
                      href={promoVideoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-900 hover:border-slate-300"
                    >
                      <Icon name="globe" size={14} />
                      Watch Promotional Video →
                    </a>
                  )}
                </div>
              )}
              {galleryImages.length > 0 && (
                <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
                  {galleryImages.map((fn) => (
                    <img
                      key={fn}
                      src={galleryMediaUrl(event?.id, fn, publicSlug)}
                      alt={`${event?.name || "Event"} gallery`}
                      className="h-40 w-full rounded-xl border border-slate-200 object-cover"
                    />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Registration Section (integrated with dynamic form & ticket categories) */}
          <section
            id="lp-register"
            aria-label={isPublic ? "Event registration" : "Registration preview"}
            className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm md:col-span-2"
          >
            <div
              className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 text-white sm:px-6"
              style={{
                background: `linear-gradient(115deg, #0B172A 0%, ${primaryColor} 100%)`,
              }}
            >
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-teal-200">
                  Tickets &amp; Registration
                </p>
                <h2 className="mt-0.5 text-lg font-bold tracking-tight sm:text-xl">
                  Register for {landing.heading || event?.name || "this event"}
                </h2>
                <p className="mt-1 text-xs text-slate-200">
                  {isPublic
                    ? availability?.message || "Choose a free ticket category and fill in your registration details."
                    : Array.isArray(registrationFields)
                      ? "Preview of your event registration form. Live attendee submissions open in Phase 06."
                      : "Registration form fields and free ticket categories will connect here in upcoming phases."}
                </p>
              </div>
              {!Array.isArray(registrationFields) && !hasTickets && (
                <button
                  type="button"
                  disabled
                  className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-lg bg-white px-4 text-xs font-bold text-slate-900 opacity-90 sm:text-sm"
                >
                  Registration opens in Phase 05
                </button>
              )}
            </div>

            {(hasTickets || Array.isArray(registrationFields) || (isPublic && availability && !canRegister)) && (
              <div className="space-y-5 p-5 sm:p-6">
                {availability && !canRegister && (
                  <div
                    role="status"
                    className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900 sm:text-sm"
                  >
                    {availability.message}
                  </div>
                )}

                {hasTickets && (
                  <div>
                    <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900">
                        Select a Free Ticket Category
                      </h3>
                      {availability?.event_remaining != null && (
                        <span className="text-xs font-medium text-slate-500">
                          {availability.event_remaining} total seats remaining
                        </span>
                      )}
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {ticketCategories.map((cat) => {
                        const enabled = Boolean(cat.available && canRegister);
                        const selected = enabled && selectedCategory?.id === cat.id;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            disabled={!enabled}
                            aria-pressed={selected}
                            onClick={() => setChosenCategoryId(cat.id)}
                            className={
                              "flex flex-col justify-between rounded-xl border p-3.5 text-left transition-colors " +
                              (selected
                                ? "bg-teal-50/50 shadow-sm"
                                : enabled
                                  ? "border-slate-200 bg-white hover:border-slate-300"
                                  : "cursor-not-allowed border-slate-200 bg-slate-50 opacity-60")
                            }
                            style={
                              selected
                                ? { borderColor: primaryColor, boxShadow: `0 0 0 1px ${primaryColor}` }
                                : undefined
                            }
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-sm font-bold text-slate-900">
                                {cat.name}
                              </span>
                              <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800">
                                Free
                              </span>
                            </div>
                            <p className="mt-2 text-xs font-medium text-slate-600">
                              {cat.remaining > 0
                                ? `${cat.remaining} remaining`
                                : "Full"}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                    {selectedCategory && (
                      <p className="mt-2.5 text-xs font-medium text-slate-700">
                        Selected ticket:{" "}
                        <span className="font-bold text-slate-900">
                          {selectedCategory.name}
                        </span>{" "}
                        (Free)
                      </p>
                    )}
                  </div>
                )}

                {Array.isArray(registrationFields) && (
                  <DynamicRegistrationForm
                    fields={registrationFields}
                    primaryColor={primaryColor}
                    previewMode={!isPublic}
                    publicMode={isPublic}
                    selectedTicket={selectedCategory}
                    requiresTicketSelection={hasTickets}
                    disabled={isPublic && (!canRegister || (hasTickets && !selectedCategory))}
                    disabledMessage={isPublic && !canRegister ? availability?.message : ""}
                    submitting={submitting}
                    submitError={submitError}
                    onRegisterSubmit={
                      isPublic && onRegisterSubmit && selectedCategory
                        ? (answers) => onRegisterSubmit(selectedCategory.id, answers)
                        : null
                    }
                    submitLabel={
                      isPublic
                        ? canRegister
                          ? onRegisterSubmit
                            ? "Complete Free Registration"
                            : "Continue Free Registration"
                          : "Registration Unavailable"
                        : "Validate Registration Preview"
                    }
                  />
                )}
              </div>
            )}
          </section>
        </div>
      </main>

      {/* Minimal Footer */}
      <footer className="bg-[#0B172A] text-slate-300">
        <div
          className={`${containerClass} flex flex-wrap items-center justify-between gap-3 py-4 text-xs`}
        >
          <span className="font-bold text-white">
            {event?.name || landing.heading}
          </span>
          {(footerEmail || footerPhone) && (
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-400">
              {footerEmail && <span>{footerEmail}</span>}
              {footerPhone && <span>{footerPhone}</span>}
            </div>
          )}
        </div>
      </footer>
    </div>
  );
}
