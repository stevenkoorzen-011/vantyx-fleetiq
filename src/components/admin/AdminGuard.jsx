import { ShieldAlert } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";

export default function AdminGuard({ children }) {
  const { user, isLoadingAuth } = useAuth();

  if (isLoadingAuth) {
    return <p className="py-10 text-sm text-muted-foreground">Checking permissions…</p>;
  }

  if (user?.role !== "admin") {
    return (
      <div className="panel flex flex-col items-center gap-3 px-6 py-14 text-center">
        <span className="grid h-12 w-12 place-items-center rounded-xl bg-warning/12 text-warning ring-1 ring-warning/30">
          <ShieldAlert className="h-6 w-6" />
        </span>
        <h2 className="font-heading text-lg font-semibold text-white">Administrator access required</h2>
        <p className="max-w-sm text-sm text-muted-foreground">
          Configuration changes are restricted to administrators. Ask your site administrator for access if you need to
          edit fleet master data or reporting rules.
        </p>
      </div>
    );
  }

  return children;
}