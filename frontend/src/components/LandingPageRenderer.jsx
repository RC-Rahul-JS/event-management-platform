const FONT_MAP = {
  sans: 'Inter, "Segoe UI", system-ui, sans-serif',
  serif: 'Georgia, Cambria, "Times New Roman", serif',
  mono: '"Cascadia Code", Consolas, ui-monospace, monospace',
};

function formatTime(value) {
  return value ? value.slice(0, 5) : "";
}

export function mediaUrl(eventId, filename) {
  if (!eventId || !filename) return "";
  return `/api/events/${eventId}/landing-page/images/${filename}`;
}

function SectionBlock({ eventId, section, theme }) {
  const data = section.data || {};
  const surfaceClass =
    theme.surface_style === "tinted"
      ? "rounded-xl border border-black/10 bg-black/[0.03] p-5 sm:p-6"
      : "rounded-xl border border-black/10 bg-white/85 p-5 sm:p-6 shadow-sm";

  return (
    <section className={surfaceClass}>
      <h2
        className="text-xl font-semibold tracking-tight"
        style={{ color: theme.primary_color }}
      >
        {section.title}
      </h2>
      {section.content && (
        <p className="mt-2 whitespace-pre-line text-sm leading-6 opacity-90">
          {section.content}
        </p>
      )}

      {section.type === "about" && data.image && (
        <img
          src={mediaUrl(eventId, data.image)}
          alt={section.title}
          className="mt-4 max-h-72 w-full rounded-lg border border-black/10 object-cover"
        />
      )}

      {section.type === "schedule" && (
        <ol className="mt-4 space-y-3">
          {(data.items || []).length === 0 ? (
            <li className="text-sm opacity-70">No schedule items added yet.</li>
          ) : (
            (data.items || []).map((item) => (
              <li
                key={item.id}
                className="flex flex-col gap-1 rounded-lg border border-black/10 bg-white/70 p-3.5 sm:flex-row sm:items-start sm:gap-4"
              >
                <span
                  className="shrink-0 text-xs font-bold uppercase tracking-wider"
                  style={{ color: theme.primary_color }}
                >
                  {item.time}
                </span>
                <div className="min-w-0">
                  <p className="font-semibold">{item.title}</p>
                  {item.description && (
                    <p className="mt-0.5 text-sm opacity-80">{item.description}</p>
                  )}
                </div>
              </li>
            ))
          )}
        </ol>
      )}

      {section.type === "speakers" && (
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {(data.items || []).length === 0 ? (
            <p className="text-sm opacity-70">No speakers added yet.</p>
          ) : (
            (data.items || []).map((speaker) => (
              <article
                key={speaker.id}
                className="flex items-start gap-3 rounded-lg border border-black/10 bg-white/75 p-4"
              >
                {speaker.photo ? (
                  <img
                    src={mediaUrl(eventId, speaker.photo)}
                    alt={speaker.name}
                    className="h-14 w-14 shrink-0 rounded-full border border-black/10 object-cover"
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
                  <h3 className="font-semibold">{speaker.name}</h3>
                  {speaker.designation && (
                    <p className="text-xs font-medium opacity-75">
                      {speaker.designation}
                    </p>
                  )}
                  {speaker.description && (
                    <p className="mt-1 text-xs leading-5 opacity-85">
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
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {(data.items || []).length === 0 ? (
            <p className="text-sm opacity-70">No sponsors added yet.</p>
          ) : (
            (data.items || []).map((sponsor) => (
              <div
                key={sponsor.id}
                className="flex items-center gap-3 rounded-lg border border-black/10 bg-white/75 p-3"
              >
                {sponsor.logo && (
                  <img
                    src={mediaUrl(eventId, sponsor.logo)}
                    alt={`${sponsor.name} logo`}
                    className="h-10 w-10 shrink-0 rounded object-contain"
                  />
                )}
                <span className="truncate text-sm font-semibold">
                  {sponsor.name}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {section.type === "venue" && (
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          {data.venue_name && (
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider opacity-65">
                Venue
              </dt>
              <dd className="mt-0.5 font-medium">{data.venue_name}</dd>
            </div>
          )}
          {data.address && (
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider opacity-65">
                Address
              </dt>
              <dd className="mt-0.5">{data.address}</dd>
            </div>
          )}
          {data.location_details && (
            <div className="sm:col-span-2">
              <dt className="text-xs font-semibold uppercase tracking-wider opacity-65">
                Location details
              </dt>
              <dd className="mt-0.5 whitespace-pre-line">
                {data.location_details}
              </dd>
            </div>
          )}
          {data.online_details && (
            <div className="sm:col-span-2">
              <dt className="text-xs font-semibold uppercase tracking-wider opacity-65">
                Online participation
              </dt>
              <dd className="mt-0.5 break-words">{data.online_details}</dd>
            </div>
          )}
        </dl>
      )}

      {section.type === "faq" && (
        <dl className="mt-4 space-y-3">
          {(data.items || []).length === 0 ? (
            <li className="list-none text-sm opacity-70">No FAQs added yet.</li>
          ) : (
            (data.items || []).map((faq) => (
              <div
                key={faq.id}
                className="rounded-lg border border-black/10 bg-white/75 p-3.5"
              >
                <dt className="font-semibold">{faq.question}</dt>
                <dd className="mt-1 whitespace-pre-line text-sm opacity-85">
                  {faq.answer}
                </dd>
              </div>
            ))
          )}
        </dl>
      )}

      {section.type === "contact" && (
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          {data.organizer_name && (
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider opacity-65">
                Organizer
              </dt>
              <dd className="mt-0.5 font-medium">{data.organizer_name}</dd>
            </div>
          )}
          {data.contact_email && (
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider opacity-65">
                Email
              </dt>
              <dd className="mt-0.5 break-all">{data.contact_email}</dd>
            </div>
          )}
          {data.contact_phone && (
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider opacity-65">
                Phone
              </dt>
              <dd className="mt-0.5">{data.contact_phone}</dd>
            </div>
          )}
          {data.additional_info && (
            <div className="sm:col-span-2">
              <dt className="text-xs font-semibold uppercase tracking-wider opacity-65">
                Additional notes
              </dt>
              <dd className="mt-0.5 whitespace-pre-line">
                {data.additional_info}
              </dd>
            </div>
          )}
        </dl>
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
      className="overflow-hidden rounded-2xl border border-black/10 shadow-sm"
      style={{
        backgroundColor: theme.background_color,
        color: theme.text_color,
        fontFamily,
      }}
    >
      <header
        className={
          isModern
            ? "grid gap-0 border-b border-black/10 md:grid-cols-[1.15fr_0.85fr]"
            : "border-b border-black/10"
        }
      >
        {bannerSrc ? (
          <img
            src={bannerSrc}
            alt={landing.heading || event?.name || "Event banner"}
            className={
              isModern
                ? "h-56 w-full object-cover md:order-2 md:h-full md:min-h-64"
                : "h-56 w-full object-cover sm:h-64"
            }
          />
        ) : (
          <div
            className={isModern ? "min-h-40 md:order-2" : "h-24"}
            style={{ backgroundColor: theme.primary_color }}
          />
        )}

        <div className="p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wider">
            {event?.category && (
              <span
                className="rounded-full px-2.5 py-1 text-white"
                style={{ backgroundColor: theme.primary_color }}
              >
                {event.category}
              </span>
            )}
            {event?.event_type && (
              <span className="rounded-full border border-black/15 px-2.5 py-1 capitalize">
                {event.event_type}
              </span>
            )}
          </div>
          <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">
            {landing.heading}
          </h1>
          {landing.subheading && (
            <p className="mt-2 text-base font-medium opacity-85">
              {landing.subheading}
            </p>
          )}
          {event && (
            <p className="mt-3 text-sm opacity-80">
              {event.event_date} · {formatTime(event.start_time)}–
              {formatTime(event.end_time)}
              {event.event_type === "offline" && event.venue
                ? ` · ${event.venue}`
                : event.online_event_url
                  ? " · Online Event"
                  : ""}
            </p>
          )}
          <p className="mt-4 whitespace-pre-line text-sm leading-6 opacity-90">
            {landing.description}
          </p>

          {(landing.highlights || []).length > 0 && (
            <ul className="mt-5 flex flex-wrap gap-2">
              {landing.highlights.map((item, index) => (
                <li
                  key={`${index}-${item}`}
                  className="rounded-lg border border-black/10 bg-white/80 px-3 py-1.5 text-xs font-semibold"
                >
                  {item}
                </li>
              ))}
            </ul>
          )}
        </div>
      </header>

      <div className="space-y-5 p-6 sm:p-8">
        {(landing.sections || []).map((section) => (
          <SectionBlock
            key={section.id}
            eventId={event?.id}
            section={section}
            theme={theme}
          />
        ))}

        {/* Integration point for Phase 04/05 registration form and tickets */}
        <section
          aria-label="Registration preview"
          className="rounded-xl border border-dashed border-black/20 bg-white/75 p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2
                className="text-lg font-semibold"
                style={{ color: theme.primary_color }}
              >
                Event Registration
              </h2>
              <p className="mt-1 text-sm opacity-80">
                Registration fields and free ticket categories will appear here once configured in upcoming phases.
              </p>
            </div>
            <button
              type="button"
              disabled
              className="rounded-lg px-4 py-2.5 text-sm font-semibold text-white opacity-65"
              style={{ backgroundColor: theme.primary_color }}
            >
              Registration opens in Phase 05
            </button>
          </div>
        </section>
      </div>
    </article>
  );
}
