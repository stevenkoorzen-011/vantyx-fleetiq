export default function Panel({ title, subtitle, action, children, className = "", bodyClassName = "" }) {
  return (
    <section className={`panel animate-fade-rise ${className}`}>
      {(title || action) && (
        <div className="flex items-start justify-between gap-3 border-b border-border/60 px-5 py-4">
          <div className="min-w-0">
            {title && <h3 className="truncate text-sm font-semibold text-white">{title}</h3>}
            {subtitle && <p className="mt-0.5 truncate text-xs text-muted-foreground">{subtitle}</p>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      <div className={`px-5 py-4 ${bodyClassName}`}>{children}</div>
    </section>
  );
}