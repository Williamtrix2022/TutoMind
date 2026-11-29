import { Activity, House, Inbox, Library, MessagesSquare, Thermometer } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { Role } from "@/lib/types";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export const NAV_BY_ROLE: Record<Role, NavItem[]> = {
  student: [
    { href: "/", label: "Inicio", icon: House },
    { href: "/tutor", label: "Tutor", icon: MessagesSquare },
  ],
  teacher: [
    { href: "/", label: "Inicio", icon: House },
    { href: "/riesgo", label: "Riesgo", icon: Activity },
    { href: "/temas", label: "Temas", icon: Thermometer },
    { href: "/materias", label: "Materias", icon: Library },
    { href: "/solicitudes", label: "Solicitudes", icon: Inbox },
  ],
};

/** A section stays highlighted on its inner pages (e.g. one subject inside "Materias"). */
export function isActive(href: string, pathname: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/** "3 pendientes" for screen readers; the badge itself only shows the number. */
export function badgeLabel(count: number): string {
  return count === 1 ? "1 pendiente" : `${count} pendientes`;
}
