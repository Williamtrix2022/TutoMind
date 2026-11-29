"use client";

import { motion } from "motion/react";
import { ArrowLeft, CircleAlert, CircleCheck, LoaderCircle, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { MessageBubble } from "@/components/tutor/message-bubble";
import { Card } from "@/components/ui/card";
import { useTicket, useUpdateTicket } from "@/lib/api/hooks/use-tickets";
import type { Ticket, TicketMessage } from "@/lib/api/hooks/use-tickets";
import type { ChatMessage } from "@/lib/hooks/use-tutor-chat";
import { spring, tap } from "@/lib/motion";
import { formatDateTime, REASON_LABEL } from "@/lib/tickets";

function BackLink() {
  return (
    <Link href="/solicitudes" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-fg">
      <ArrowLeft className="size-4" aria-hidden />
      Solicitudes
    </Link>
  );
}

/** The conversation is shown with the same bubbles the student saw, Markdown and LaTeX included. */
const toChatMessages = (messages: TicketMessage[]): ChatMessage[] =>
  messages.map((m, index) => ({
    id: `${index}-${m.created_at}`,
    role: m.role,
    content: m.content,
    sources: [],
    streaming: false,
    error: null,
  }));

/** One help request: who asked, from which subject, why, and the whole conversation. */
export function TicketDetailView({ ticketId }: { ticketId: string }) {
  const detail = useTicket(ticketId);
  const messages = useMemo(() => (detail.data ? toChatMessages(detail.data.messages) : []), [detail.data]);

  if (!detail.data) {
    return (
      <div className="space-y-6">
        <BackLink />
        {detail.isError ? (
          <div role="alert" className="flex flex-wrap items-center gap-3 rounded-3xl border border-danger/40 bg-card p-5 shadow-card">
            <CircleAlert className="size-5 shrink-0 text-ink-danger" aria-hidden />
            <p className="min-w-0 flex-1 text-sm">No pudimos abrir la solicitud. {detail.error.message}</p>
          </div>
        ) : (
          <div className="h-72 animate-pulse rounded-3xl bg-line" aria-busy aria-label="Cargando solicitud" />
        )}
      </div>
    );
  }

  const { ticket } = detail.data;

  return (
    <div className="space-y-6">
      <BackLink />
      <TicketHeader ticket={ticket} />

      <section aria-labelledby="conversation-title" className="space-y-4">
        <h2 id="conversation-title" className="text-xl">
          Conversación con el tutor
        </h2>
        {messages.length === 0 ? (
          <p className="text-sm text-muted">Esta solicitud no tiene mensajes guardados.</p>
        ) : (
          <div className="space-y-5" aria-label={`Conversación de ${ticket.student_name} con el tutor`} role="log">
            {messages.map((message) => (
              <MessageBubble key={message.id} message={message} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function TicketHeader({ ticket }: { ticket: Ticket }) {
  const update = useUpdateTicket(ticket.ticket_id);
  const resolved = ticket.status === "resolved";

  return (
    <Card className="space-y-4 p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-semibold text-ink-primary">{ticket.course_name}</p>
          <h1 className="text-3xl">{ticket.student_name}</h1>
          <p className="text-sm text-muted">
            {REASON_LABEL[ticket.reason]}. Recibida el {formatDateTime(ticket.created_at)}
            {resolved && ticket.resolved_at ? `; atendida el ${formatDateTime(ticket.resolved_at)}.` : "."}
          </p>
        </div>
        <motion.button
          type="button"
          whileTap={tap}
          transition={spring}
          disabled={update.isPending}
          onClick={() => update.mutate(resolved ? "open" : "resolved")}
          className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-semibold disabled:opacity-70 ${
            resolved ? "border border-line text-muted hover:text-fg" : "bg-primary text-on-primary"
          }`}
        >
          {update.isPending ? (
            <LoaderCircle className="size-4 animate-spin" aria-hidden />
          ) : resolved ? (
            <RotateCcw className="size-4" aria-hidden />
          ) : (
            <CircleCheck className="size-4" aria-hidden />
          )}
          {resolved ? "Reabrir" : "Marcar como atendida"}
        </motion.button>
      </div>

      {ticket.last_question && (
        <blockquote className="rounded-2xl border-l-4 border-glow bg-canvas/70 px-4 py-3 text-sm leading-relaxed">
          <p className="mb-1 text-xs font-semibold text-muted">Última pregunta</p>«{ticket.last_question}»
        </blockquote>
      )}

      {update.isError && (
        <p role="alert" className="text-sm text-ink-danger">
          No se pudo actualizar la solicitud. {update.error.message}
        </p>
      )}
      <p className="sr-only" role="status" aria-live="polite">
        {update.isSuccess ? (resolved ? "Marcada como atendida." : "Solicitud reabierta.") : ""}
      </p>
    </Card>
  );
}
