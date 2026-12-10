import { useState } from "react";
import { Icon } from "./Icon";

const FONT_MAP = {
  sans: 'Inter, "Segoe UI", system-ui, sans-serif',
  serif: 'Georgia, Cambria, "Times New Roman", serif',
  mono: '"Cascadia Code", Consolas, ui-monospace, monospace',
};

const SHORT_NAV_LABELS = {
  about: "About",
  schedule: "Schedule",
  speakers: "Speakers",
  sponsors: "Sponsors",
  venue: "Venue",
  faq: "FAQs",
  contact: "Contact",
};

const SECTION_EYEBROWS = {
  about: "About the event",
  schedule: "Event schedule",
  speakers: "Speakers & guests",
  sponsors: "Our sponsors",
  venue: "Venue details",
  faq: "Frequently asked questions",
  contact: "Contact information",
};

const HIGHLIGHT_TONES = [
  "bg-emerald-50 text-emerald-900 border-emerald-200/70",
  "bg-indigo-50 text-indigo-900 border-indigo-200/70",
  "bg-amber-50 text-amber-900 border-amber-200/70",
];

function formatTime(value) {
  return value ? value.slice(0, 5) : "";
}

export function mediaUrl(eventId, filename) {
  if (!eventId || !filename) return "";
  return `/api/events/${eventId}/landing-page/images/${filename}`;
}

function FaqAccordion({ items, primaryColor, compact }) {
  const [openId, setOpenId] = useState(items[0]?.id || null);
  if (items.length === 0) {
    return (
      <p className="text-sm text-slate-500">
        No FAQ items configured yet.
      </p>
    );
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
              className={`flex w-full items-center justify-between gap-4 text-left font-semibold text-slate-900 transition-colors hover:bg-slate-50 ${
                compact ? "px-4 py-3 text-sm" : "px-5 py-4 text-[15px]"
              }`}
            >
              <span>{faq.question}</span>
              <span
                aria-hidden="true"
                className="shrink-0 text-base font-bold"
                style={{ color: primaryColor }}
              >
                {expanded ? "−" : "+"}
              </span>
            </button>
            {expanded && (
              <div
                className={`border-t border-slate-100 whitespace-pre-line text-slate-600 ${
                  compact ? "px-4 py-3 text-xs leading-5" : "px-5 py-3.5 text-[15px] leading-6"
                }`}
              >
                {faq.answer}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function SectionHeading({ eyebrow, title, primaryColor, compact }) {
  return (
    <div className={compact ? "mb-4" : "mb-6"}>
      <p
        className="text-[11px] font-bold uppercase tracking-[0.14em]"
        style={{ color: primaryColor }}
      >
        {eyebrow}
      </p>
      <h2
        className={
          compact
            ? "mt-1 text-xl font-bold tracking-tight"
            : "mt-1.5 text-[28px] font-bold leading-tight tracking-tight sm:text-[34px]"
        }
      >
        {title}
      </h2>
    </div>
  );
}

function RenderSection({ eventId, section, highlights, primaryColor, surfaceStyle, compact }) {
  const data = section.data || {};
  const eyebrow = SECTION_EYEBROWS[section.type] || section.type;
  const cardSurface =
    surfaceStyle === "tinted"
      ? "rounded-2xl border border-slate-200/80 bg-slate-100/70"
      : "rounded-2xl border border-slate-200/90 bg-white shadow-sm";

  const scheduleItems = (data.items || []).filter(
    (i) => i.time?.trim() || i.title?.trim(),
  );
  const speakerItems = (data.items || []).filter((i) => i.name?.trim());
  const sponsorItems = (data.items || []).filter((i) => i.name?.trim());
  const faqItems = (data.items || []).filter(
    (i) => i.question?.trim() || i.answer?.trim(),
  );

  if (section.type === "about") {
    const hasHighlights = (highlights || []).length > 0;
    return (
      <section id={`lp-sec-${section.id}`} className="scroll-mt-20">
        <div
          className={`grid items-start gap-8 ${
            hasHighlights && !compact ? "lg:grid-cols-[1.1fr_1fr]" : ""
          }`}
        >
          <div>
            <SectionHeading
              eyebrow={eyebrow}
              title={section.title}
              primaryColor={primaryColor}
              compact={compact}
            />
            {section.content && (
              <p
                className={`whitespace-pre-line opacity-85 ${
                  compact ? "text-sm leading-6" : "text-[15px] leading-7 sm:text-base"
                }`}
              >
                {section.content}
              </p>
            )}
            {data.image && (
              <img
                src={mediaUrl(eventId, data.image)}
                alt={section.title}
                className="mt-5 max-h-72 w-full rounded-2xl border border-slate-200 object-cover shadow-sm"
              />
            )}
          </div>

          {hasHighlights && (
            <div
              className={`grid gap-3 ${
                compact ? "sm:grid-cols-2" : "sm:grid-cols-2 xl:grid-cols-3"
              }`}
            >
              {highlights.map((item, idx) => (
                <div
                  key={`${idx}-${item}`}
                  className={`rounded-2xl border p-4 shadow-sm ${
                    HIGHLIGHT_TONES[idx % HIGHLIGHT_TONES.length]
                  }`}
                >
                  <span
                    className="inline-grid h-8 w-8 place-items-center rounded-lg text-white"
                    style={{ backgroundColor: primaryColor }}
                  >
                    <Icon name="activity" size={15} />
                  </span>
                  <p className="mt-3 text-sm font-semibold leading-snug">{item}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    );
  }

  if (section.type === "schedule") {
    return (
      <section id={`lp-sec-${section.id}`} className="scroll-mt-20">
        <SectionHeading
          eyebrow={eyebrow}
          title={section.title}
          primaryColor={primaryColor}
          compact={compact}
        />
        {section.content && (
          <p className="mb-4 whitespace-pre-line text-[15px] leading-6 opacity-85">
            {section.content}
          </p>
        )}
        <div className={`${cardSurface} ${compact ? "p-4" : "p-6 sm:p-8"}`}>
          {scheduleItems.length === 0 ? (
            <p className="text-sm text-slate-500">
              Add session timings and titles in the builder.
            </p>
          ) : (
            <ol
              className="space-y-5 border-l-2 pl-5"
              style={{ borderColor: primaryColor }}
            >
              {scheduleItems.map((item) => (
                <li key={item.id} className="relative">
                  <span
                    aria-hidden="true"
                    className="absolute -left-[27px] top-1.5 h-3 w-3 rounded-full border-2 border-white"
                    style={{ backgroundColor: primaryColor }}
                  />
                  <div className="grid gap-1 sm:grid-cols-[8.5rem_1fr] sm:items-baseline sm:gap-4">
                    <span
                      className="text-xs font-bold uppercase tracking-wide"
                      style={{ color: primaryColor }}
                    >
                      {item.time || "TBA"}
                    </span>
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        {item.title || "Untitled session"}
                      </h3>
                      {item.description && (
                        <p className="mt-1 text-sm leading-6 text-slate-600">
                          {item.description}
                        </p>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
      </section>
    );
  }

  if (section.type === "speakers") {
    return (
      <section id={`lp-sec-${section.id}`} className="scroll-mt-20">
        <SectionHeading
          eyebrow={eyebrow}
          title={section.title}
          primaryColor={primaryColor}
          compact={compact}
        />
        {section.content && (
          <p className="mb-4 whitespace-pre-line text-[15px] leading-6 opacity-85">
            {section.content}
          </p>
        )}
        {speakerItems.length === 0 ? (
          <div className={`${cardSurface} p-6 text-sm text-slate-500`}>
            No speakers added yet.
          </div>
        ) : (
          <div
            className={`grid gap-5 ${
              compact ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3"
            }`}
          >
            {speakerItems.map((speaker) => (
              <article
                key={speaker.id}
                className={`${cardSurface} overflow-hidden p-5 text-center`}
              >
                {speaker.photo ? (
                  <img
                    src={mediaUrl(eventId, speaker.photo)}
                    alt={speaker.name}
                    className="mx-auto h-24 w-24 rounded-2xl border border-slate-200 object-cover"
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className="mx-auto grid h-24 w-24 place-items-center rounded-2xl text-xl font-bold text-white"
                    style={{ backgroundColor: primaryColor }}
                  >
                    {speaker.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <h3 className="mt-4 text-base font-bold text-slate-900">
                  {speaker.name}
                </h3>
                {speaker.designation && (
                  <p
                    className="mt-0.5 text-xs font-semibold"
                    style={{ color: primaryColor }}
                  >
                    {speaker.designation}
                  </p>
                )}
                {speaker.description && (
                  <p className="mt-2 text-sm leading-6 text-slate-600">
                    {speaker.description}
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    );
  }

  if (section.type === "sponsors") {
    return (
      <section id={`lp-sec-${section.id}`} className="scroll-mt-20">
        <div
          className="rounded-2xl border border-slate-200/80 p-6 sm:p-8"
          style={{ backgroundColor: `${primaryColor}10` }}
        >
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-sm">
              <p
                className="text-[11px] font-bold uppercase tracking-[0.14em]"
                style={{ color: primaryColor }}
              >
                {eyebrow}
              </p>
              <h2 className="mt-1 text-2xl font-bold tracking-tight sm:text-[28px]">
                {section.title}
              </h2>
              {section.content && (
                <p className="mt-2 text-sm leading-6 opacity-80">
                  {section.content}
                </p>
              )}
            </div>

            <div className="flex flex-1 flex-wrap items-center gap-3 lg:justify-end">
              {sponsorItems.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No sponsors added yet.
                </p>
              ) : (
                sponsorItems.map((sponsor) => (
                  <div
                    key={sponsor.id}
                    className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3 shadow-sm"
                  >
                    {sponsor.logo && (
                      <img
                        src={mediaUrl(eventId, sponsor.logo)}
                        alt={`${sponsor.name} logo`}
                        className="h-9 w-9 shrink-0 rounded object-contain"
                      />
                    )}
                    <span className="text-sm font-bold text-slate-900">
                      {sponsor.name}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </section>
    );
  }

  if (section.type === "venue") {
    return (
      <section id={`lp-sec-${section.id}`} className="scroll-mt-20">
        <SectionHeading
          eyebrow={eyebrow}
          title={section.title}
          primaryColor={primaryColor}
          compact={compact}
        />
        <div className={`${cardSurface} p-6 sm:p-7`}>
          <div className="grid gap-4 sm:grid-cols-2">
            {data.venue_name && (
              <div className="flex items-start gap-3">
                <span
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-white"
                  style={{ backgroundColor: primaryColor }}
                >
                  <Icon name="mapPin" size={16} />
                </span>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Venue
                  </p>
                  <p className="mt-0.5 text-base font-bold text-slate-900">
                    {data.venue_name}
                  </p>
                  {data.address && data.address !== data.venue_name && (
                    <p className="mt-1 text-sm text-slate-600">{data.address}</p>
                  )}
                </div>
              </div>
            )}
            {!data.venue_name && data.address && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Address
                </p>
                <p className="mt-1 text-sm text-slate-700">{data.address}</p>
              </div>
            )}
            {data.location_details && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Location details
                </p>
                <p className="mt-1 whitespace-pre-line text-sm leading-6 text-slate-600">
                  {data.location_details}
                </p>
              </div>
            )}
            {data.online_details && (
              <div className="flex items-start gap-3 sm:col-span-2">
                <Icon name="globe" size={18} className="mt-0.5 shrink-0 text-slate-500" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Online participation
                  </p>
                  <p className="mt-0.5 break-words text-sm font-medium text-slate-800">
                    {data.online_details}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    );
  }

  if (section.type === "faq") {
    return (
      <section id={`lp-sec-${section.id}`} className="scroll-mt-20">
        <SectionHeading
          eyebrow={eyebrow}
          title={section.title}
          primaryColor={primaryColor}
          compact={compact}
        />
        {section.content && (
          <p className="mb-4 whitespace-pre-line text-[15px] leading-6 opacity-85">
            {section.content}
          </p>
        )}
        <FaqAccordion
          items={faqItems}
          primaryColor={primaryColor}
          compact={compact}
        />
      </section>
    );
  }

  return (
    <section id={`lp-sec-${section.id}`} className="scroll-mt-20">
      <SectionHeading
        eyebrow={eyebrow}
        title={section.title}
        primaryColor={primaryColor}
        compact={compact}
      />
      <div className={`${cardSurface} p-6 sm:p-7`}>
        <div className="grid gap-4 sm:grid-cols-3">
          {data.organizer_name && (
            <div className="flex items-start gap-3">
              <Icon name="building" size={18} className="mt-0.5 shrink-0 text-slate-500" />
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Organizer
                </p>
                <p className="mt-0.5 text-sm font-bold text-slate-900">
                  {data.organizer_name}
                </p>
              </div>
            </div>
          )}
          {data.contact_email && (
            <div className="flex items-start gap-3">
              <Icon name="mail" size={18} className="mt-0.5 shrink-0 text-slate-500" />
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Email
                </p>
                <p className="mt-0.5 break-all text-sm font-medium text-slate-900">
                  {data.contact_email}
                </p>
              </div>
            </div>
          )}
          {data.contact_phone && (
            <div className="flex items-start gap-3">
              <Icon name="phone" size={18} className="mt-0.5 shrink-0 text-slate-500" />
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Phone
                </p>
                <p className="mt-0.5 text-sm font-medium text-slate-900">
                  {data.contact_phone}
                </p>
              </div>
            </div>
          )}
          {data.additional_info && (
            <div className="border-t border-slate-200 pt-3 sm:col-span-3">
              <p className="whitespace-pre-line text-sm leading-6 text-slate-600">
                {data.additional_info}
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export function LandingPageRenderer({ event, landing, compact = false }) {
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

  const bannerSrc = mediaUrl(event?.id, landing.banner);
  const eventLogoSrc = event?.has_logo ? `/api/events/${event.id}/logo` : "";
  const isModern = landing.template === "modern";
  const sections = landing.sections || [];
  const hasAbout = sections.some((s) => s.type === "about");

  const contactSection = sections.find((s) => s.type === "contact")?.data;
  const footerEmail = contactSection?.contact_email || event?.contact_email || "";
  const footerPhone = contactSection?.contact_phone || event?.contact_phone || "";

  const containerClass = compact
    ? "mx-auto w-full px-4 sm:px-5"
    : "mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-8";

  return (
    <div
      className="w-full overflow-x-hidden"
      style={{
        backgroundColor,
        color: textColor,
        fontFamily,
      }}
    >
      {/* 1. Website Navigation Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div
          className={`${containerClass} flex min-h-16 flex-wrap items-center justify-between gap-3 py-2`}
        >
          <a
            href="#lp-hero"
            className="flex min-w-0 items-center gap-2.5 text-slate-900"
          >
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
            <span className="truncate text-base font-bold tracking-tight">
              {event?.name || landing.heading}
            </span>
          </a>

          {!compact && (
            <nav
              aria-label="Event sections"
              className="hidden items-center gap-1 md:flex"
            >
              <a
                href="#lp-hero"
                className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                Home
              </a>
              {sections.map((sec) => (
                <a
                  key={sec.id}
                  href={`#lp-sec-${sec.id}`}
                  className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                >
                  {SHORT_NAV_LABELS[sec.type] || sec.title}
                </a>
              ))}
            </nav>
          )}

          <a
            href="#lp-register"
            className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-4 text-xs font-semibold text-white shadow-sm sm:text-sm"
            style={{ backgroundColor: primaryColor }}
          >
            Register Now →
          </a>
        </div>
      </header>

      {/* 2. Hero Section */}
      <section
        id="lp-hero"
        className={`relative isolate flex items-center overflow-hidden bg-[#0B172A] text-white ${
          compact ? "min-h-[260px]" : "min-h-[420px] lg:min-h-[490px]"
        }`}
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
            background: bannerSrc && !isModern
              ? `linear-gradient(95deg, rgba(11,23,42,0.92) 0%, rgba(11,23,42,0.78) 55%, rgba(11,23,42,0.52) 100%), radial-gradient(circle at bottom left, ${primaryColor}55 0%, transparent 55%)`
              : `radial-gradient(circle at top right, ${primaryColor}45 0%, transparent 55%), linear-gradient(135deg, #0B172A 0%, #0F2937 100%)`,
          }}
        />

        <div
          className={`${containerClass} ${
            compact ? "py-8" : "py-12 md:py-16"
          } grid items-center gap-8 ${
            isModern && bannerSrc && !compact ? "lg:grid-cols-[1.15fr_0.85fr]" : ""
          }`}
        >
          <div className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em]">
              {event?.category && (
                <span className="rounded-full bg-white/15 px-3 py-1 backdrop-blur-sm">
                  {event.category}
                </span>
              )}
              {event?.event_type && (
                <span className="rounded-full border border-white/25 px-3 py-1 capitalize">
                  {event.event_type}
                </span>
              )}
            </div>

            <h1
              className={
                compact
                  ? "mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl"
                  : "mt-4 text-4xl font-extrabold tracking-tight sm:text-5xl lg:text-[54px] lg:leading-[1.08]"
              }
            >
              {landing.heading}
            </h1>

            {landing.subheading && (
              <p
                className={`mt-3 max-w-2xl text-slate-200 ${
                  compact ? "text-sm" : "text-base sm:text-lg"
                }`}
              >
                {landing.subheading}
              </p>
            )}

            {!hasAbout && landing.description && (
              <p className="mt-3 max-w-2xl whitespace-pre-line text-sm leading-6 text-slate-300">
                {landing.description}
              </p>
            )}

            {event && (
              <div
                className={`mt-5 flex flex-wrap items-center gap-x-6 gap-y-3 text-slate-100 ${
                  compact ? "text-xs" : "text-sm"
                }`}
              >
                <div className="flex items-center gap-2">
                  <Icon name="calendar" size={16} className="shrink-0 opacity-85" />
                  <span>
                    {event.event_date} · {formatTime(event.start_time)}–
                    {formatTime(event.end_time)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Icon
                    name={event.event_type === "online" ? "globe" : "mapPin"}
                    size={16}
                    className="shrink-0 opacity-85"
                  />
                  <span>
                    {event.event_type === "online"
                      ? "Online Event"
                      : event.venue || "Venue announced"}
                  </span>
                </div>
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <a
                href="#lp-register"
                className="inline-flex min-h-11 items-center gap-2 rounded-xl px-5 text-sm font-bold text-slate-950 shadow-sm transition-opacity hover:opacity-95"
                style={{ backgroundColor: "#2DD4BF" }}
              >
                Register for Free →
              </a>
            </div>
          </div>

          {isModern && bannerSrc && (
            <img
              src={bannerSrc}
              alt={landing.heading || event?.name || "Event banner"}
              className="h-56 w-full rounded-2xl border border-white/20 object-cover shadow-xl lg:h-72"
            />
          )}
        </div>
      </section>

      {/* 3. Configured Event Sections in Organizer Order */}
      <main
        className={`${containerClass} ${
          compact ? "space-y-8 py-7" : "space-y-12 py-12 md:space-y-14 md:py-14"
        }`}
      >
        {!hasAbout && (landing.highlights || []).length > 0 && (
          <section aria-label="Event highlights">
            <div className="grid gap-3 sm:grid-cols-3">
              {landing.highlights.map((item, idx) => (
                <div
                  key={`${idx}-${item}`}
                  className={`rounded-2xl border p-4 shadow-sm ${
                    HIGHLIGHT_TONES[idx % HIGHLIGHT_TONES.length]
                  }`}
                >
                  <p className="text-sm font-semibold">{item}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {sections.map((section) => (
          <RenderSection
            key={section.id}
            eventId={event?.id}
            section={section}
            highlights={landing.highlights}
            primaryColor={primaryColor}
            surfaceStyle={theme.surface_style}
            compact={compact}
          />
        ))}

        {/* 4. Registration CTA Section (Phase 04/05 integration point) */}
        <section
          id="lp-register"
          aria-label="Registration preview"
          className="scroll-mt-20 rounded-2xl p-6 text-white shadow-md sm:p-9"
          style={{
            background: `linear-gradient(115deg, #0B172A 0%, ${primaryColor} 100%)`,
          }}
        >
          <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
            <div className="max-w-xl">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-teal-200">
                Tickets &amp; Registration
              </p>
              <h2 className="mt-1 text-2xl font-bold tracking-tight sm:text-[30px]">
                Ready to be part of {landing.heading || event?.name || "this event"}?
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-200">
                Registration form fields and free ticket categories will connect here once configured in Phases 04–05.
              </p>
            </div>
            <button
              type="button"
              disabled
              className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-white px-5 text-sm font-bold text-slate-900 opacity-90"
            >
              Registration opens in Phase 05
            </button>
          </div>
        </section>
      </main>

      {/* 5. Minimal Professional Footer */}
      <footer className="bg-[#0B172A] text-slate-300">
        <div
          className={`${containerClass} flex flex-col justify-between gap-4 py-7 sm:flex-row sm:items-center`}
        >
          <div className="flex items-center gap-2.5 text-white">
            <span
              aria-hidden="true"
              className="grid h-7 w-7 place-items-center rounded-md text-xs font-bold text-white"
              style={{ backgroundColor: primaryColor }}
            >
              {(event?.name || landing.heading || "E").slice(0, 1).toUpperCase()}
            </span>
            <span className="text-sm font-bold">
              {event?.name || landing.heading}
            </span>
          </div>

          {!compact && sections.length > 0 && (
            <nav aria-label="Footer sections" className="flex flex-wrap gap-x-5 gap-y-2 text-xs">
              <a href="#lp-hero" className="hover:text-white">
                Home
              </a>
              {sections.map((sec) => (
                <a
                  key={sec.id}
                  href={`#lp-sec-${sec.id}`}
                  className="hover:text-white"
                >
                  {SHORT_NAV_LABELS[sec.type] || sec.title}
                </a>
              ))}
            </nav>
          )}

          {(footerEmail || footerPhone) && (
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
              {footerEmail && <span>{footerEmail}</span>}
              {footerPhone && <span>{footerPhone}</span>}
            </div>
          )}
        </div>
      </footer>
    </div>
  );
}
