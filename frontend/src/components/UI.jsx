import { Icon } from "./Icon";

export function Card({ children, className = "" }) {
  return <section className={"panel " + className}>{children}</section>;
}
export function PageHeading({ label, title, action, children }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        {label && <p className="eyebrow mb-2 text-primary">{label}</p>}
        <h1 className="text-[26px] font-semibold leading-tight tracking-tight">{title}</h1>
        {children && <p className="mt-2 text-sm leading-6 text-muted">{children}</p>}
      </div>
      {action}
    </header>
  );
}
export function Loading({ children }) {
  return (
    <span role="status" className="inline-flex items-center gap-2">
      <span className="spinner" aria-hidden="true" />
      {children}
    </span>
  );
}
export function ErrorMessage({ children }) {
  return children ? (
    <p role="alert" className="my-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">
      <Icon name="alert" className="shrink-0" />
      {children}
    </p>
  ) : null;
}
export function EmptyState({
  title = "No events yet",
  description = "Your organization’s events will appear here.",
  action = null,
}) {
  return (
    <div className="flex min-h-48 flex-col items-center justify-center px-5 py-7 text-center">
      <svg aria-hidden="true" width="90" height="62" viewBox="0 0 90 62" fill="none">
        <ellipse cx="45" cy="33" rx="40" ry="25" fill="#F0F8F7" />
        <g transform="rotate(-12 43 31)">
          <rect x="19" y="12" width="43" height="32" rx="5" fill="#D5EAE7" stroke="#91BAB4" />
        </g>
        <rect x="28" y="16" width="43" height="33" rx="5" fill="white" stroke="#528D86" />
        <path d="M28 25h43 M39 12v8m20-8v8" stroke="#528D86" strokeWidth="2" />
        <path d="M38 32h6m5 0h6m-17 7h6" stroke="#90BCB6" strokeWidth="2" />
      </svg>
      <h3 className="mt-3 font-semibold">{title}</h3>
      <p className="mt-1 max-w-xs text-sm leading-6 text-muted">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
