import { TicketDetailView } from "@/components/tickets/ticket-detail-view";

export const metadata = { title: "Solicitud" };

export default async function TicketPage({ params }: { params: Promise<{ ticketId: string }> }) {
  const { ticketId } = await params;
  return <TicketDetailView ticketId={decodeURIComponent(ticketId)} />;
}
