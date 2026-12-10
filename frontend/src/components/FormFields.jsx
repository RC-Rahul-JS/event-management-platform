import { useId } from "react";

export function Input({ label, hint, action, ...props }) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      <div className="relative">
        <input
          {...props}
          id={id}
          aria-describedby={hint ? id + "-hint" : undefined}
          className={"control " + (action ? "pr-12" : "")}
        />
        {action}
      </div>
      {hint && (
        <p id={id + "-hint"} className="mt-1 text-xs leading-5 text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}
export function Textarea({ label, ...props }) {
  return (
    <label className="grid gap-1.5 text-sm font-medium">
      {label}
      <textarea {...props} className="control resize-y font-normal" />
    </label>
  );
}
