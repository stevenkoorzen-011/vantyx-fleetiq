export function Field({ label, hint, children, className = "" }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-xs font-medium text-muted-foreground">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-muted-foreground/70">{hint}</span>}
    </label>
  );
}

const base =
  "w-full rounded-xl border border-border bg-white/[0.03] px-3 text-sm text-white placeholder:text-muted-foreground/60 focus:border-primary/60 focus:outline-none focus:ring-2 focus:ring-primary/20";

export function Input(props) {
  return <input {...props} className={`h-10 ${base} ${props.className || ""}`} />;
}

export function Textarea(props) {
  return <textarea rows={3} {...props} className={`${base} py-2 ${props.className || ""}`} />;
}

export function Select({ children, ...props }) {
  return (
    <select {...props} className={`h-10 ${base} ${props.className || ""}`}>
      {children}
    </select>
  );
}

export function Toggle({ checked, onChange, label }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="flex items-center gap-2 text-xs text-white"
    >
      <span
        className={`relative h-5 w-9 rounded-full transition-colors ${checked ? "bg-primary" : "bg-white/15"}`}
      >
        <span
          className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${
            checked ? "translate-x-4" : "translate-x-0.5"
          }`}
        />
      </span>
      {label}
    </button>
  );
}