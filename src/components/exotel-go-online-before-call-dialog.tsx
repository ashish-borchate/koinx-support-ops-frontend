import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { api } from "@/lib/api";

export function ExotelGoOnlineBeforeCallDialog({
  open,
  onOpenChange,
  onWentOnline,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onWentOnline?: () => void;
}) {
  const queryClient = useQueryClient();
  const goOnlineM = useMutation({
    mutationFn: () =>
      api<{ ok: true; available: boolean }>("/api/call-analytics/presence/availability", {
        method: "POST",
        body: JSON.stringify({ available: true }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["call-analytics-mapped-phone"] });
      void queryClient.invalidateQueries({ queryKey: ["call-analytics-presence"] });
      toast.success("You are online on Exotel. You can place the call now.");
      onOpenChange(false);
      onWentOnline?.();
    },
    onError: (e: Error) => toast.error(e.message || "Could not go online on Exotel"),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Go online on Exotel first</DialogTitle>
          <DialogDescription>
            Your Exotel device is off, so you will not receive the bridge call. Turn availability on, then try again.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" disabled={goOnlineM.isPending} onClick={() => goOnlineM.mutate()}>
            {goOnlineM.isPending ? "Turning on…" : "Go online"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}