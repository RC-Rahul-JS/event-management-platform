import { Icon } from "./Icon";

const FONT_MAP = {
  sans: 'Inter, "Segoe UI", system-ui, sans-serif',
  serif: 'Georgia, Cambria, "Times New Roman", serif',
  mono: '"Cascadia Code", Consolas, ui-monospace, monospace',
};

const SECTION_META = {
  about: { label: "Overview", icon: "building" },
  schedule: { label: "Schedule", icon: "clock" },
  speakers: { label: "Speakers & Guests", icon: "users" },
  sponsors: { label: "Partners & Sponsors", icon: "building" },
  venue: { label: "Venue & Access", icon: "mapPin" },
  faq: { label: "FAQs", icon: "alert" },
  contact: { label: "Contact", icon: "mail" },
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
    <div className="mb-4 flex items-center gap-3">
      <span
        aria-hidden="true"
        className="h-6 w-1.5 rounded-full"
        style={{ backgroundColor: primaryColor }}
      />
      <div>
        <p
          className="text-[10px] font-bold uppercase tracking-[0.16em]"
          style={{ color: primaryColor }}
        >
          {label}
        </p>
        <h2 className="text-xl font-bold tracking-tight">{title}</h2>
      </div>
    </div>
  );
}

function SectionBlock({ eventId, section, theme }) {
  const data = section.data || {};
  const meta = SECTION_META[section.type] || { label: section.type, icon: "calendar" };
  const isCompactHalf = section.type === "venue" || section.type === "contact";
  const bandClass =
    theme.surface_style === "tinted"
      ? "rounded-2xl bg-black/[0.04] p-5 sm:p-6"
      : "rounded-2xl bg-white/80 p-5 shadow-sm ring-1 ring-black/5 sm:p-6";

  const scheduleItems = (data.items || []).filter((i) => i.time?.trim() || i.title?.trim());
  const speakerItems = (data.items || []).filter((i) => i.name?.trim());
  const sponsorItems = (data.items || []).filter((i) => i.name?.trim());
  const faqItems = (data.items || []).filter((i) => i.question?.trim() || i.answer?.trim());

  return (
    <section className={`${bandClass} ${isCompactHalf ? "" : "md:col-span-2"}`}>
      <SectionHeading
        label={meta.label}
        title={section.title}
        primaryColor={theme.primary_color}
      />

      {section.content && (
        <p className="whitespace-pre-line text-sm leading-7 opacity-90">
          {section.content}
        </p>
      )}

      {section.type === "about" && data.image && (
        <img
          src={mediaUrl(eventId, data.image)}
          alt={section.title}
          className="mt-4 max-h-72 w-full rounded-xl object-cover shadow-sm"
        />
      )}

      {section.type === "schedule" && (
        <ol
          className="mt-4 space-y-4 border-l-2 pl-5"
          style={{ borderColor: theme.primary_color }}
        >
          {scheduleItems.length === 0 ? (
            <li className="text-xs opacity-65">
              Add session timings and titles in the editor to display your schedule.
            </li>
          ) : (
            scheduleItems.map((item) => (
              <li key={item.id} className="relative">
                <span
                  aria-hidden="true"
                  className="absolute -left-[27px] top-1.5 h-3 w-3 rounded-full border-2 border-white"
                  style={{ backgroundColor: theme.primary_color }}
                />
                <span
                  className="inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white"
                  style={{ backgroundColor: theme.primary_color }}
                >
                  {item.time || "TBA"}
                </span>
                <p className="mt-1 text-base font-semibold">
                  {item.title || "Untitled session"}
                </p>
                {item.description && (
                  <p className="mt-0.5 text-sm leading-6 opacity-80">
                    {item.description}
                  </p>
                )}
              </li>
            ))
          )}
        </ol>
      )}

      {section.type === "speakers" && (
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {speakerItems.length === 0 ? (
            <p className="text-xs opacity-65">
              Enter speaker names and details in the editor to display guest cards.
            </p>
          ) : (
            speakerItems.map((speaker) => (
              <article
                key={speaker.id}
                className="flex items-start gap-4 rounded-xl bg-white/90 p-4 shadow-sm ring-1 ring-black/5"
              >
                {speaker.photo ? (
                  <img
                    src={mediaUrl(eventId, speaker.photo)}
                    alt={speaker.name}
                    className="h-14 w-14 shrink-0 rounded-full object-cover ring-2 ring-black/10"
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className="grid h-14 w-14 shrink-0 place-items-center rounded-full text-sm font-bold text-white"
                    style={{ backgroundColor: theme.primary_color }}
                  >
                    {speaker.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <h3 className="text-base font-bold">{speaker.name}</h3>
                  {speaker.designation && (
                    <p
                      className="text-xs font-semibold"
                      style={{ color: theme.primary_color }}
                    >
                      {speaker.designation}
                    </p>
                  )}
                  {speaker.description && (
                    <p className="mt-1.5 text-xs leading-5 opacity-80">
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
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {sponsorItems.length === 0 ? (
            <p className="text-xs opacity-65">
              Enter sponsor names and optional logos in the editor.
            </p>
          ) : (
            sponsorItems.map((sponsor) => (
              <div
                key={sponsor.id}
                className="flex items-center gap-3 rounded-xl bg-white/90 px-4 py-3 shadow-sm ring-1 ring-black/5"
              >
                {sponsor.logo && (
                  <img
                    src={mediaUrl(eventId, sponsor.logo)}
                    alt={`${sponsor.name} logo`}
                    className="h-9 w-9 shrink-0 rounded object-contain"
                  />
                )}
                <span className="text-sm font-bold">{sponsor.name}</span>
              </div>
            ))
          )}
        </div>
      )}

      {section.type === "venue" && (
        <div className="mt-2 space-y-3 text-sm">
          {data.venue_name && (
            <div className="flex items-start gap-2.5">
              <Icon name="mapPin" size={16} className="mt-1 shrink-0 opacity-70" />
              <div>
                <p className="font-semibold">{data.venue_name}</p>
                {data.address && <p className="text-xs opacity-80">{data.address}</p>}
              </div>
            </div>
          )}
          {!data.venue_name && data.address && (
            <p className="opacity-85">{data.address}</p>
          )}
          {data.location_details && (
            <p className="whitespace-pre-line text-xs leading-5 opacity-80">
              {data.location_details}
            </p>
          )}
          {data.online_details && (
            <div className="flex items-start gap-2.5 pt-1">
              <Icon name="globe" size={16} className="mt-0.5 shrink-0 opacity-70" />
              <p className="break-words text-xs font-medium">{data.online_details}</p>
            </div>
          )}
        </div>
      )}

      {section.type === "faq" && (
        <dl className="mt-4 space-y-3">
          {faqItems.length === 0 ? (
            <div className="text-xs opacity-65">
              Enter questions and answers in the editor to display FAQs.
            </div>
          ) : (
            faqItems.map((faq, idx) => (
              <div
                key={faq.id}
                className="rounded-xl bg-white/85 p-4 ring-1 ring-black/5"
              >
                <dt className="text-sm font-bold">
                  <span style={{ color: theme.primary_color }}>Q{idx + 1}. </span>
                  {faq.question}
                </dt>
                <dd className="mt-1.5 whitespace-pre-line text-xs leading-5 opacity-85">
                  {faq.answer}
                </dd>
              </div>
            ))
          )}
        </dl>
      )}

      {section.type === "contact" && (
        <div className="mt-2 space-y-2.5 text-sm">
          {data.organizer_name && (
            <p className="font-semibold">{data.organizer_name}</p>
          )}
          {data.contact_email && (
            <p className="flex items-center gap-2 break-all text-xs">
              <Icon name="mail" size={15} className="shrink-0 opacity-70" />
              <span>{data.contact_email}</span>
            </p>
          )}
          {data.contact_phone && (
            <p className="flex items-center gap-2 text-xs">
              <Icon name="phone" size={15} className="shrink-0 opacity-70" />
              <span>{data.contact_phone}</span>
            </p>
          )}
          {data.additional_info && (
            <p className="whitespace-pre-line pt-1 text-xs leading-5 opacity-80">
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
      className="overflow-hidden rounded-2xl shadow-md ring-1 ring-black/10"
      style={{
        backgroundColor: theme.background_color,
        color: theme.text_color,
        fontFamily,
      }}
    >
      {/* Dramatic Event Banner Hero */}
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
                  "linear-gradient(180deg, rgba(15,23,42,0.58) 0%, rgba(15,23,42,0.86) 100%)",
              }}
            />
          </>
        )}

        <div
          className={
            isModern && bannerSrc
              ? "grid items-center gap-6 p-6 sm:p-8 md:grid-cols-[1.15fr_0.85fr]"
              : "p-6 sm:p-9"
          }
        >
          <div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em]">
              {event?.category && (
                <span className="rounded-full bg-white/20 px-3 py-1 backdrop-blur-sm">
                  {event.category}
                </span>
              )}
              {event?.event_type && (
                <span className="rounded-full border border-white/30 px-3 py-1 capitalize">
                  {event.event_type}
                </span>
              )}
            </div>

            <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">
              {landing.heading}
            </h1>
            {landing.subheading && (
              <p className="mt-2 max-w-2xl text-base text-white/90">
                {landing.subheading}
              </p>
            )}

            {event && (
              <div className="mt-5 flex flex-wrap gap-3 text-xs font-medium text-white/95">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5">
                  <Icon name="calendar" size={14} />
                  {event.event_date}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5">
                  <Icon name="clock" size={14} />
                  {formatTime(event.start_time)}–{formatTime(event.end_time)}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5">
                  <Icon
                    name={event.event_type === "online" ? "globe" : "mapPin"}
                    size={14}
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
              className="h-52 w-full rounded-xl border border-white/20 object-cover shadow-lg"
            />
          )}
        </div>
      </header>

      {/* Event Intro & Highlights Band */}
      <div className="border-b border-black/10 bg-white/60 px-6 py-5 sm:px-8">
        <p className="whitespace-pre-line text-sm leading-7 opacity-90">
          {landing.description}
        </p>
        {(landing.highlights || []).length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-2">
            {landing.highlights.map((item, index) => (
              <li
                key={`${index}-${item}`}
                className="rounded-full px-3 py-1 text-xs font-semibold text-white"
                style={{ backgroundColor: theme.primary_color }}
              >
                {item}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Organized Editorial Sections */}
      <div className="grid gap-5 p-6 sm:p-8 md:grid-cols-2">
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
          className="flex flex-wrap items-center justify-between gap-4 rounded-2xl p-6 text-white shadow-sm md:col-span-2"
          style={{
            background: `linear-gradient(135deg, ${theme.primary_color} 0%, #0F172A 100%)`,
          }}
        >
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/80">
              Tickets &amp; Registration
            </p>
            <h2 className="mt-1 text-xl font-bold">Reserve Your Spot</h2>
            <p className="mt-1 text-xs text-white/85">
              Registration fields and free ticket categories will appear here once configured in upcoming phases.
            </p>
          </div>
          <button
            type="button"
            disabled
            className="rounded-lg bg-white px-4 py-2.5 text-xs font-bold text-slate-900 opacity-85"
          >
            Registration opens in Phase 05
          </button>
        </section>
      </div>
    </article>
  );
}
