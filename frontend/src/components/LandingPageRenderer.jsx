import { Icon } from "./Icon";

const FONT_MAP = {
  sans: 'Inter, "Segoe UI", system-ui, sans-serif',
  serif: 'Georgia, Cambria, "Times New Roman", serif',
  mono: '"Cascadia Code", Consolas, ui-monospace, monospace',
};

const SECTION_META = {
  about: { label: "Overview" },
  schedule: { label: "Schedule" },
  speakers: { label: "Speakers & Guests" },
  sponsors: { label: "Partners & Sponsors" },
  venue: { label: "Venue & Access" },
  faq: { label: "FAQs" },
  contact: { label: "Contact" },
};

function formatTime(value) {
  return value ? value.slice(0, 5) : "";
}

export function mediaUrl(eventId, filename) {
  if (!eventId || !filename) return "";
  return `/api/events/${eventId}/landing-page/images/${filename}`;
}

function SectionHeading({ label, title, primaryColor }) {
  return (
    <div className="mb-2 flex items-center gap-2">
      <span
        aria-hidden="true"
        className="h-4 w-1 rounded-full"
        style={{ backgroundColor: primaryColor }}
      />
      <div className="min-w-0">
        <p
          className="text-[9px] font-bold uppercase tracking-[0.15em]"
          style={{ color: primaryColor }}
        >
          {label}
        </p>
        <h2 className="truncate text-sm font-bold tracking-tight">{title}</h2>
      </div>
    </div>
  );
}

function SectionBlock({ eventId, section, theme }) {
  const data = section.data || {};
  const meta = SECTION_META[section.type] || { label: section.type };
  const isWide =
    section.type === "schedule" ||
    section.type === "speakers" ||
    section.type === "sponsors";
  const bandClass =
    theme.surface_style === "tinted"
      ? "rounded-xl border border-black/10 bg-black/[0.045] p-3 backdrop-blur-sm"
      : "rounded-xl border border-white/70 bg-white/80 p-3 shadow-sm ring-1 ring-black/5 backdrop-blur-sm";

  const scheduleItems = (data.items || []).filter((i) => i.time?.trim() || i.title?.trim());
  const speakerItems = (data.items || []).filter((i) => i.name?.trim());
  const sponsorItems = (data.items || []).filter((i) => i.name?.trim());
  const faqItems = (data.items || []).filter((i) => i.question?.trim() || i.answer?.trim());

  return (
    <section className={`${bandClass} ${isWide ? "md:col-span-2" : ""}`}>
      <SectionHeading
        label={meta.label}
        title={section.title}
        primaryColor={theme.primary_color}
      />

      {section.content && (
        <p className="whitespace-pre-line text-xs leading-5 opacity-90">
          {section.content}
        </p>
      )}

      {section.type === "about" && data.image && (
        <img
          src={mediaUrl(eventId, data.image)}
          alt={section.title}
          className="mt-2 max-h-32 w-full rounded-lg object-cover"
        />
      )}

      {section.type === "schedule" && (
        <ol
          className="mt-1.5 grid gap-2 border-l-2 pl-3 sm:grid-cols-2"
          style={{ borderColor: theme.primary_color }}
        >
          {scheduleItems.length === 0 ? (
            <li className="text-xs opacity-65 sm:col-span-2">
              Add session timings and titles in the editor.
            </li>
          ) : (
            scheduleItems.map((item) => (
              <li
                key={item.id}
                className="rounded-lg bg-white/70 px-2.5 py-1.5 ring-1 ring-black/5"
              >
                <span
                  className="inline-block rounded px-1.5 py-0.5 text-[10px] font-bold text-white"
                  style={{ backgroundColor: theme.primary_color }}
                >
                  {item.time || "TBA"}
                </span>
                <p className="mt-1 text-xs font-semibold">
                  {item.title || "Untitled session"}
                </p>
                {item.description && (
                  <p className="mt-0.5 text-[11px] leading-4 opacity-80">
                    {item.description}
                  </p>
                )}
              </li>
            ))
          )}
        </ol>
      )}

      {section.type === "speakers" && (
        <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
          {speakerItems.length === 0 ? (
            <p className="text-xs opacity-65">
              Enter speaker names in the editor to display guest cards.
            </p>
          ) : (
            speakerItems.map((speaker) => (
              <article
                key={speaker.id}
                className="flex items-start gap-2.5 rounded-lg bg-white/70 p-2 ring-1 ring-black/5"
              >
                {speaker.photo ? (
                  <img
                    src={mediaUrl(eventId, speaker.photo)}
                    alt={speaker.name}
                    className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-black/10"
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-[11px] font-bold text-white"
                    style={{ backgroundColor: theme.primary_color }}
                  >
                    {speaker.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <h3 className="text-xs font-bold">{speaker.name}</h3>
                  {speaker.designation && (
                    <p
                      className="text-[11px] font-semibold"
                      style={{ color: theme.primary_color }}
                    >
                      {speaker.designation}
                    </p>
                  )}
                  {speaker.description && (
                    <p className="mt-0.5 text-[11px] leading-4 opacity-80">
                      {speaker.description}
                    </p>
                  )}
                </div>
              </article>
            ))
          )}
        </div>
      )}

      {section.type === "sponsors" && (
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          {sponsorItems.length === 0 ? (
            <p className="text-xs opacity-65">
              Enter sponsor names and optional logos in the editor.
            </p>
          ) : (
            sponsorItems.map((sponsor) => (
              <div
                key={sponsor.id}
                className="flex items-center gap-2 rounded-lg bg-white/75 px-3 py-1.5 ring-1 ring-black/5"
              >
                {sponsor.logo && (
                  <img
                    src={mediaUrl(eventId, sponsor.logo)}
                    alt={`${sponsor.name} logo`}
                    className="h-6 w-6 shrink-0 rounded object-contain"
                  />
                )}
                <span className="text-xs font-bold">{sponsor.name}</span>
              </div>
            ))
          )}
        </div>
      )}

      {section.type === "venue" && (
        <div className="space-y-1 text-xs">
          {data.venue_name && (
            <p className="flex items-start gap-1.5 font-semibold">
              <Icon name="mapPin" size={14} className="mt-0.5 shrink-0 opacity-70" />
              <span>
                {data.venue_name}
                {data.address && data.address !== data.venue_name
                  ? ` — ${data.address}`
                  : ""}
              </span>
            </p>
          )}
          {!data.venue_name && data.address && (
            <p className="opacity-85">{data.address}</p>
          )}
          {data.location_details && (
            <p className="whitespace-pre-line text-[11px] leading-4 opacity-80">
              {data.location_details}
            </p>
          )}
          {data.online_details && (
            <p className="flex items-start gap-1.5 break-words text-[11px] font-medium">
              <Icon name="globe" size={13} className="mt-0.5 shrink-0 opacity-70" />
              <span>{data.online_details}</span>
            </p>
          )}
        </div>
      )}

      {section.type === "faq" && (
        <dl className="mt-1.5 space-y-1.5">
          {faqItems.length === 0 ? (
            <div className="text-xs opacity-65">
              Enter questions and answers in the editor to display FAQs.
            </div>
          ) : (
            faqItems.map((faq, idx) => (
              <div
                key={faq.id}
                className="rounded-lg bg-white/70 px-2.5 py-1.5 ring-1 ring-black/5"
              >
                <dt className="text-xs font-bold">
                  <span style={{ color: theme.primary_color }}>Q{idx + 1}. </span>
                  {faq.question}
                </dt>
                <dd className="mt-0.5 whitespace-pre-line text-[11px] leading-4 opacity-85">
                  {faq.answer}
                </dd>
              </div>
            ))
          )}
        </dl>
      )}

      {section.type === "contact" && (
        <div className="space-y-1 text-xs">
          {data.organizer_name && (
            <p className="font-semibold">{data.organizer_name}</p>
          )}
          {data.contact_email && (
            <p className="flex items-center gap-1.5 break-all text-[11px]">
              <Icon name="mail" size={13} className="shrink-0 opacity-70" />
              <span>{data.contact_email}</span>
            </p>
          )}
          {data.contact_phone && (
            <p className="flex items-center gap-1.5 text-[11px]">
              <Icon name="phone" size={13} className="shrink-0 opacity-70" />
              <span>{data.contact_phone}</span>
            </p>
          )}
          {data.additional_info && (
            <p className="whitespace-pre-line text-[11px] leading-4 opacity-80">
              {data.additional_info}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

export function LandingPageRenderer({ event, landing }) {
  const theme = landing.theme_settings || {
    primary_color: "#0F766E",
    background_color: "#F8FAFC",
    text_color: "#0F172A",
    font_family: "sans",
    surface_style: "clean",
  };
  const bannerSrc = mediaUrl(event?.id, landing.banner);
  const isModern = landing.template === "modern";
  const fontFamily = FONT_MAP[theme.font_family] || FONT_MAP.sans;

  return (
    <article
      className="relative isolate overflow-hidden rounded-2xl shadow-md ring-1 ring-black/10"
      style={{
        backgroundColor: theme.background_color,
        color: theme.text_color,
        fontFamily,
      }}
    >
      {/* Full-page subtle ambient banner image overlay (or soft themed gradient when no banner) */}
      {bannerSrc ? (
        <>
          <img
            src={bannerSrc}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-20 h-full w-full scale-105 object-cover opacity-[0.18] blur-[2px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10"
            style={{
              background: `linear-gradient(180deg, ${theme.primary_color}22 0%, ${theme.background_color}CC 45%, ${theme.background_color}E6 100%)`,
            }}
          />
        </>
      ) : (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10"
          style={{
            background: `radial-gradient(circle at top right, ${theme.primary_color}26 0%, transparent 55%), linear-gradient(180deg, ${theme.primary_color}1A 0%, transparent 60%)`,
          }}
        />
      )}

      {/* Compact Event Hero Banner */}
      <header
        className="relative isolate overflow-hidden text-white"
        style={{
          background: `linear-gradient(135deg, ${theme.primary_color} 0%, #0F172A 100%)`,
        }}
      >
        {bannerSrc && !isModern && (
          <>
            <img
              src={bannerSrc}
              alt={landing.heading || event?.name || "Event banner"}
              className="absolute inset-0 -z-20 h-full w-full object-cover"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 -z-10"
              style={{
                background:
                  "linear-gradient(180deg, rgba(15,23,42,0.48) 0%, rgba(15,23,42,0.86) 100%)",
              }}
            />
          </>
        )}

        <div
          className={
            isModern && bannerSrc
              ? "grid items-center gap-4 px-5 pb-9 pt-5 sm:px-6 md:grid-cols-[1.2fr_0.8fr]"
              : "px-5 pb-9 pt-5 sm:px-6"
          }
        >
          <div>
            <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em]">
              {event?.category && (
                <span className="rounded-full bg-white/20 px-2.5 py-0.5 backdrop-blur-sm">
                  {event.category}
                </span>
              )}
              {event?.event_type && (
                <span className="rounded-full border border-white/30 px-2.5 py-0.5 capitalize">
                  {event.event_type}
                </span>
              )}
            </div>

            <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
              {landing.heading}
            </h1>
            {landing.subheading && (
              <p className="mt-1 max-w-2xl text-sm text-white/90">
                {landing.subheading}
              </p>
            )}

            {event && (
              <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-medium text-white/95">
                <span className="inline-flex items-center gap-1 rounded-md bg-white/15 px-2.5 py-1">
                  <Icon name="calendar" size={12} />
                  {event.event_date}
                </span>
                <span className="inline-flex items-center gap-1 rounded-md bg-white/15 px-2.5 py-1">
                  <Icon name="clock" size={12} />
                  {formatTime(event.start_time)}–{formatTime(event.end_time)}
                </span>
                <span className="inline-flex items-center gap-1 rounded-md bg-white/15 px-2.5 py-1">
                  <Icon
                    name={event.event_type === "online" ? "globe" : "mapPin"}
                    size={12}
                  />
                  {event.event_type === "online"
                    ? "Online Event"
                    : event.venue || "Venue announced"}
                </span>
              </div>
            )}
          </div>

          {isModern && bannerSrc && (
            <img
              src={bannerSrc}
              alt={landing.heading || event?.name || "Event banner"}
              className="h-32 w-full rounded-xl border border-white/20 object-cover shadow-lg"
            />
          )}
        </div>
      </header>

      {/* Overlapping Frosted Content Sheet */}
      <div className="relative z-10 mx-3 -mt-5 mb-3 space-y-2.5 rounded-xl border border-white/60 bg-white/70 p-3 shadow-md backdrop-blur-md sm:mx-4 sm:p-3.5">
        <div className="flex flex-col gap-2 border-b border-black/10 pb-2.5">
          <p className="whitespace-pre-line text-xs leading-5 opacity-90">
            {landing.description}
          </p>
          {(landing.highlights || []).length > 0 && (
            <ul className="flex flex-wrap gap-1.5">
              {landing.highlights.map((item, index) => (
                <li
                  key={`${index}-${item}`}
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white"
                  style={{ backgroundColor: theme.primary_color }}
                >
                  {item}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="grid items-start gap-2.5 md:grid-cols-2">
          {(landing.sections || []).map((section) => (
            <SectionBlock
              key={section.id}
              eventId={event?.id}
              section={section}
              theme={theme}
            />
          ))}

          {/* Phase 04/05 Registration Banner Integration Point */}
          <section
            aria-label="Registration preview"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3 text-white shadow-sm md:col-span-2"
            style={{
              background: `linear-gradient(135deg, ${theme.primary_color} 0%, #0F172A 100%)`,
            }}
          >
            <div>
              <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-white/80">
                Tickets &amp; Registration
              </p>
              <h2 className="text-sm font-bold">Reserve Your Spot</h2>
              <p className="text-[11px] text-white/85">
                Registration fields and free tickets open in upcoming phases.
              </p>
            </div>
            <button
              type="button"
              disabled
              className="rounded-lg bg-white px-3.5 py-2 text-xs font-bold text-slate-900 opacity-90"
            >
              Registration opens in Phase 05
            </button>
          </section>
        </div>
      </div>
    </article>
  );
}
