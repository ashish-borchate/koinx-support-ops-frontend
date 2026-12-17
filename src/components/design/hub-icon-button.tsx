import { forwardRef, type ComponentProps, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type HubIconButtonProps = Omit<ComponentProps<typeof Button>, "aria-label" | "title"> & {
  label: string;
  children: ReactNode;
};

/** Icon-only control with matching tooltip (`title`) and `aria-label`. */
export const HubIconButton = forwardRef<HTMLButtonElement, HubIconButtonProps>(function HubIconButton(
  { label, children, className, variant = "outline", size = "icon", ...props },
  ref,
) {
  return (
    <Button
      ref={ref}
      type="button"
      variant={variant}
      size={size}
      className={cn(className)}
      aria-label={label}
      title={label}
      {...props}
    >
      {children}
    </Button>
  );
});