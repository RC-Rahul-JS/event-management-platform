export function Button({ children, variant="secondary", className="", type="button", ...props }) {
  return <button type={type} className={`btn ${variant==="primary"?"btn-primary":"btn-secondary"} ${className}`} {...props}>{children}</button>;
}
