// Full-screen card shared by the auth pages; it sets its own color tokens so it stays readable under any theme.
import VantyxLogo from "@/components/brand/VantyxLogo";

export function AuthLayout({ icon: Icon, title, subtitle, footer, children }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] text-foreground">
      <div className="w-full max-w-md">
        <div className="mb-7 text-center">
          <div className="mb-5 flex justify-center">
            <VantyxLogo width={268} />
          </div>
          <p className="font-heading text-base font-semibold uppercase tracking-[0.24em] text-white">
            <span className="brand-metal">Vantyx</span> <span className="text-primary">FLEETIQ</span>
          </p>
          <p className="mx-auto mt-2 max-w-[19rem] text-[10px] uppercase leading-relaxed tracking-[0.18em] text-muted-foreground">
            Mining Fleet Intelligence &amp; Performance Management
          </p>
          <div className="mx-auto mt-6 flex items-center justify-center gap-2">
            {Icon && <Icon className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />}
            <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
          </div>
          {subtitle && <p className="mt-1.5 text-sm text-muted-foreground">{subtitle}</p>}
        </div>
        <div className="rounded-2xl border border-border bg-card p-8 text-card-foreground shadow-sm">{children}</div>
        {footer && <p className="mt-6 text-center text-sm text-muted-foreground">{footer}</p>}
        <p className="mt-8 text-center text-[10px] uppercase tracking-[0.18em] text-muted-foreground/70">
          Powered by Vantyx Systems · See what others miss.
        </p>
      </div>
    </div>
  );
}