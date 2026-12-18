import { Link } from "react-router-dom";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export type HomeDrillPayload = {
  title: string;
  items: { title: string; subtitle?: string; href?: string; overdue?: boolean }[];
  emptyMessage?: string;
};

export function HomeDrillDialog({
  drill,
  onClose,
}: {
  drill: HomeDrillPayload | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={Boolean(drill)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[70vh] overflow-y-auto sm:max-w-md">
        {drill ?
          <>
            <DialogHeader>
              <DialogTitle>{drill.title}</DialogTitle>
            </DialogHeader>
            {drill.items.length === 0 ?
              <p className="text-sm text-muted-foreground">{drill.emptyMessage ?? "Nothing to show."}</p>
            : <ul className="space-y-2 text-sm">
                {drill.items.map((item, i) => (
                  <li key={i}>
                    {item.href ?
                      <Link
                        to={item.href}
                        className={cn("hover:underline", item.overdue && "font-medium text-red-700")}
                        onClick={onClose}
                      >
                        {item.title}
                      </Link>
                    : <span className={cn(item.overdue && "font-medium text-red-700")}>{item.title}</span>}
                    {item.subtitle ?
                      <p className="text-xs text-muted-foreground">{item.subtitle}</p>
                    : null}
                  </li>
                ))}
              </ul>
            }
          </>
        : null}
      </DialogContent>
    </Dialog>
  );
}