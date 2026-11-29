import type { ReactNode } from "react";
import type { Enrollment } from "@/lib/api/hooks/use-courses";
import { formatRelative } from "@/lib/documents";
import { initials } from "@/lib/risk";

interface EnrollmentRowProps {
  enrollment: Enrollment;
  /** Buttons for this student (approve, reject, withdraw…). */
  actions: ReactNode;
}

/** One student of a subject: who they are, when they asked, and what the teacher can do. */
export function EnrollmentRow({ enrollment, actions }: EnrollmentRowProps) {
  const when = enrollment.status === "pending" ? enrollment.requested_at : (enrollment.decided_at ?? enrollment.requested_at);
  const verb = enrollment.status === "pending" ? "Pidió unirse" : enrollment.status === "approved" ? "Aprobado" : "Rechazado";

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3.5">
      <span
        className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/15 text-sm font-bold text-ink-primary"
        aria-hidden
      >
        {initials(enrollment.name)}
      </span>
      <div className="min-w-0 flex-1 basis-40">
        <p className="truncate text-sm font-semibold">{enrollment.name}</p>
        <p className="truncate text-xs text-muted">{enrollment.email}</p>
        <p className="text-xs text-muted">
          {verb} {formatRelative(when)}
        </p>
      </div>
      <div className="ml-auto flex items-center gap-2">{actions}</div>
    </li>
  );
}
