export function Button({ children, ...props }) {
  return (
    <button type="button" className="min-h-10 rounded-lg border border-border bg-white px-4 text-sm font-semibold text-ink hover:bg-canvas disabled:opacity-60" {...props}>
      {children}
    </button>
  );
}
