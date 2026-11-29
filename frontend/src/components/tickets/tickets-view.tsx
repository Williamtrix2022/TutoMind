"use client";

import { motion } from "motion/react";
import { ChevronRight, CircleAlert, CircleCheck, Inbox } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Card } from "@/components/ui/card";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { useTickets } from "@/lib/api/hooks/use-tickets";
import type { Ticket, TicketStatus } from "@/lib/api/hooks/use-tickets";
import { formatRelative } from "@/lib/documents";
import { spring, tap } from "@/lib/motion";
import { REASON_LABEL } from "@/lib/tickets";

type Filter = TicketStatus | "all";

const FILTERS: { value: Filter; label: string }[] = [
  { value: "open", label: "Abiertas" },
  { value: "resolved", label: "Atendidas" },
  { value: "all", label: "Todas" },
];

const EMPTY: Record<Filter, string> = {
  open: "No tienes solicitudes abiertas. Cuando el tutor envíe la duda de un estudiante, aparecerá aquí.",
  resolved: "Todavía no has marcado solicitudes como atendidas.",
  all: "Aún no hay solicitudes de ayuda en tus materias.",
};

/** Open requests always come first; within each group, newest first. */
const openFirst = (list: Ticket[]) =>
  [...list].sort(
    (a, b) => Number(a.status !== "open") - Number(b.status !== "open") || b.created_at.localeCompare(a.created_at),
  );

/** Teacher inbox: the help requests the tutor sent from all their subjects. */
export function TicketsView() {
  const [filter, setFilter] = useState<Filter>("open");
  const tickets = useTickets(filter === "all" ? undefined : filter);
  const list = tickets.data ? openFirst(tickets.data.tickets) : undefined;

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-3xl md:text-4xl">Solicitudes</h1>
        <p className="max-w-prose text-sm text-muted">
          Dudas que el tutor no pudo resolver y te envió, con toda la conversación. Llegan de todas tus materias.
        </p>
      </header>

      <SegmentedControl value={filter} onChange={setFilter} options={FILTERS} label="Filtrar solicitudes" className="sm:max-w-sm" />

      {tickets.isError ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-3xl border border-danger/40 bg-card p-5 shadow-card">
          <CircleAlert className="size-5 shrink-0 text-ink-danger" aria-hidden />
          <p className="min-w-0 flex-1 text-sm">No pudimos cargar las solicitudes. {tickets.error.message}</p>
          <motion.button
            type="button"
            whileTap={tap}
            onClick={() => void tickets.refetch()}
            className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-on-primary"
          >
            Reintentar
          </motion.button>
        </div>
      ) : !list ? (
        <div className="space-y-3" aria-busy aria-label="Cargando solicitudes">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-3xl bg-line" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 px-6 py-14 text-center">
          <span className="grid size-12 place-items-center rounded-2xl bg-primary/15 text-primary">
            <Inbox className="size-6" aria-hidden />
          </span>
          <p className="max-w-sm text-sm text-muted">{EMPTY[filter]}</p>
        </Card>
      ) : (
        <ul className="space-y-3" aria-label="Solicitudes de ayuda">
          {list.map((ticket) => (
            <TicketRow key={ticket.ticket_id} ticket={ticket} />
          ))}
        </ul>
      )}
    </div>
  );
}

function TicketRow({ ticket }: { ticket: Ticket }) {
  const resolved = ticket.status === "resolved";

  return (
    <li>
      <motion.div whileTap={tap} transition={spring}>
        <Link
          href={`/solicitudes/${ticket.ticket_id}`}
          className={`group flex items-center gap-4 rounded-3xl border bg-card p-5 shadow-card transition-colors hover:border-primary/60 ${
            resolved ? "border-line" : "border-glow/50"
          }`}
        >
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
              <span className="rounded-full bg-primary/15 px-2.5 py-1 text-ink-primary">{ticket.course_name}</span>
              {resolved ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-success/20 px-2.5 py-1 text-ink-success">
                  <CircleCheck className="size-3.5" aria-hidden />
                  Atendida
                </span>
              ) : (
                <span className="rounded-full bg-glow/25 px-2.5 py-1 text-fg">{REASON_LABEL[ticket.reason]}</span>
              )}
              <span className="font-medium text-muted">{formatRelative(ticket.created_at)}</span>
            </div>
            <p className="font-semibold">{ticket.student_name}</p>
            {ticket.last_question && (
              <p className="line-clamp-2 text-sm text-muted">«{ticket.last_question}»</p>
            )}
          </div>
          <ChevronRight
            className="size-5 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
            aria-hidden
          />
        </Link>
      </motion.div>
    </li>
  );
}
