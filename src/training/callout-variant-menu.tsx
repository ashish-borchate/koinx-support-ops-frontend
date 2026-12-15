import { Palette } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const variants = ["info", "warning", "success", "danger"] as const;

export function CalloutVariantMenu({
  value,
  onChange,
}: {
  value: (typeof variants)[number];
  onChange: (v: (typeof variants)[number]) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="absolute right-2 top-2 flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-background/80"
          contentEditable={false}
          aria-label="Callout type"
        >
          <Palette className="size-3.5" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-36">
        <DropdownMenuRadioGroup value={value} onValueChange={(v) => onChange(v as (typeof variants)[number])}>
          {variants.map((v) => (
            <DropdownMenuRadioItem key={v} value={v} className="capitalize">
              {v}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}