import { NavLink } from "react-router-dom";
import { hubUnderlineNavClass, hubUnderlineTabClass } from "@/components/design/hub-tab-styles";
import { cn } from "@/lib/utils";

export function ModuleSubnav({ links, className }: { links: { to: string; label: string }[]; className?: string }) {
  return (
    <nav className={cn(hubUnderlineNavClass, "mb-6", className)} aria-label="Module sections">
      {links.map((link) => (
        <NavLink key={link.to} to={link.to} className={({ isActive }) => hubUnderlineTabClass(isActive)}>
          {link.label}
        </NavLink>
      ))}
    </nav>
  );
}