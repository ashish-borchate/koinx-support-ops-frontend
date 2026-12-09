import type { ReactNode } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { HUB_MODAL_CLASS } from "@/lib/hub-layout";
import { cn } from "@/lib/utils";

export function DrillModal({
  open,
  onOpenChange,
  title,
  description,
  children,
  className,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          HUB_MODAL_CLASS,
          "flex max-h-[min(92vh,52rem)] flex-col gap-3 overflow-hidden p-0 sm:max-h-[min(92vh,52rem)]",
          className,
        )}
      >
        <DialogHeader className="border-b px-4 py-3 pr-12 text-left">
          <DialogTitle>{title}</DialogTitle>
          {description ? <p className="text-sm font-normal text-muted-foreground">{description}</p> : null}
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">{children}</div>
      </DialogContent>
    </Dialog>
  );
}