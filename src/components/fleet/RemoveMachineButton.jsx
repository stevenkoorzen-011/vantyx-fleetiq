import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, Trash2, RotateCcw } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { setEquipmentLifecycle } from "@/lib/server-fns-production";

export default function RemoveMachineButton({ machine }) {
  const queryClient = useQueryClient();
  const lifecycleFn = useServerFn(setEquipmentLifecycle);
  const removed = machine.lifecycle_status === "inactive";

  const mutation = useMutation({
    mutationFn: () =>
      lifecycleFn({ data: { equipmentId: machine.id, action: removed ? "restore" : "remove" } }),
    onSuccess: (res) => {
      if (!res?.ok) {
        toast.error(res?.message || "The fleet list could not be changed");
        return;
      }
      queryClient.invalidateQueries({ queryKey: ["fleet-snapshot"] });
      toast.success(`${res.machineNo} ${removed ? "restored to" : "removed from"} the fleet`);
    },
    onError: (e) => toast.error(e?.message || "The fleet list could not be changed"),
  });

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <button
          className={
            removed
              ? "flex items-center justify-center gap-2 rounded-xl border border-success/40 px-3 py-2 text-xs font-semibold text-success hover:bg-success/10"
              : "flex items-center justify-center gap-2 rounded-xl border border-danger/40 px-3 py-2 text-xs font-semibold text-danger hover:bg-danger/10"
          }
        >
          {mutation.isPending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : removed ? (
            <RotateCcw className="h-3.5 w-3.5" />
          ) : (
            <Trash2 className="h-3.5 w-3.5" />
          )}
          {removed ? "Restore to fleet" : "Remove from fleet"}
        </button>
      </AlertDialogTrigger>
      <AlertDialogContent className="border-border bg-card">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-base text-white">
            {removed ? `Restore ${machine.machine_no}?` : `Remove ${machine.machine_no}?`}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-sm text-muted-foreground">
            {removed
              ? "The machine returns to the active board as standby."
              : "The machine leaves the active board. All delay, production and engine-hour history is kept."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="border-border bg-transparent text-muted-foreground hover:text-white">
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault();
              mutation.mutate();
            }}
            className={removed ? "bg-success text-[hsl(220_45%_5%)]" : "bg-danger text-white"}
          >
            {removed ? "Restore" : "Remove"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}