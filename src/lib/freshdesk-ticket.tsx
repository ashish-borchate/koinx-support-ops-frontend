import type { AnchorHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

export const FRESHDESK_TICKET_BASE_URL = "https://koinx.freshdesk.com/a/tickets";

/** Display / agent ticket number from a Freshdesk ref (strips non-digits). */
export function normalizeFreshdeskTicketNumber(input: string | number | null | undefined): string | null {
  if (input == null) return null;
  const raw = String(input).trim();
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (!digits) return null;
  return digits.replace(/^0+/, "") || digits;
}

export function freshdeskTicketUrl(ticketRef: string | number | null | undefined): string | null {
  const n = normalizeFreshdeskTicketNumber(ticketRef);
  if (!n) return null;
  return `${FRESHDESK_TICKET_BASE_URL}/${n}`;
}

type FreshdeskTicketLinkProps = {
  ticketRef: string | number;
  className?: string;
  children?: ReactNode;
  prefixHash?: boolean;
} & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href" | "children">;

export function FreshdeskTicketLink({
  ticketRef,
  className,
  children,
  prefixHash = true,
  onClick,
  ...rest
}: FreshdeskTicketLinkProps) {
  const normalized = normalizeFreshdeskTicketNumber(ticketRef);
  const url = freshdeskTicketUrl(ticketRef);
  const label =
    children ??
    (normalized ? `${prefixHash ? "#" : ""}${normalized}` : String(ticketRef));

  if (!url) {
    return <span className={cn("font-medium tabular-nums", className)}>{label}</span>;
  }

  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className={cn("font-medium tabular-nums text-primary hover:underline", className)}
      onClick={(e) => {
        e.stopPropagation();
        onClick?.(e);
      }}
      {...rest}
    >
      {label}
    </a>
  );
}