import { CircleCheck, CircleX, Hourglass } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { components } from "@/lib/api/schema";

type EnrollmentStatus = components["schemas"]["EnrollmentStatus"];

interface EnrollmentStyle {
  label: string;
  icon: LucideIcon;
  /** Literal classes so Tailwind can see them. */
  pill: string;
}

/** Color is never the only signal: every status also has a label and an icon. */
export const ENROLLMENT_STYLE: Record<EnrollmentStatus, EnrollmentStyle> = {
  pending: { label: "Pendiente", icon: Hourglass, pill: "bg-highlight/25 text-ink-caution" },
  approved: { label: "Aprobada", icon: CircleCheck, pill: "bg-success/20 text-ink-success" },
  rejected: { label: "Rechazada", icon: CircleX, pill: "bg-danger/20 text-ink-danger" },
};

/** "K7QM2XPA" → ["K7QM", "2XPA"]: shorter groups are easier to read aloud and type. */
export function joinCodeGroups(code: string): string[] {
  return code.match(/.{1,4}/g) ?? [code];
}

export function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}
