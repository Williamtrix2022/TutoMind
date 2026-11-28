import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../client";
import { toApiError } from "../errors";
import type { components } from "../schema";
import { LIVE_REFRESH } from "./use-courses";

export type Ticket = components["schemas"]["Ticket"];
export type TicketStatus = components["schemas"]["TicketStatus"];
export type TicketMessage = components["schemas"]["TicketMessage"];

const ticketsKey = ["tickets"] as const;
const ticketKey = (ticketId: string) => ["ticket", ticketId] as const;

/** Help requests from all the teacher's subjects, newest first. Without `status`, all of them. */
export function useTickets(status?: TicketStatus, { enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: [...ticketsKey, status ?? "all"],
    enabled,
    placeholderData: keepPreviousData,
    ...LIVE_REFRESH,
    queryFn: async () => {
      const { data, error, response } = await api.GET("/api/v1/tickets", { params: { query: { status } } });
      if (!data) throw toApiError(error, response.status);
      return data;
    },
  });
}

/** One request with the whole conversation that led to it. */
export function useTicket(ticketId: string) {
  return useQuery({
    queryKey: ticketKey(ticketId),
    queryFn: async () => {
      const { data, error, response } = await api.GET("/api/v1/tickets/{ticket_id}", {
        params: { path: { ticket_id: ticketId } },
      });
      if (!data) throw toApiError(error, response.status);
      return data;
    },
  });
}

/** Mark as attended (`resolved`) or reopen (`open`). */
export function useUpdateTicket(ticketId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (status: TicketStatus) => {
      const { data, error, response } = await api.PATCH("/api/v1/tickets/{ticket_id}", {
        params: { path: { ticket_id: ticketId } },
        body: { status },
      });
      if (!data) throw toApiError(error, response.status);
      return data;
    },
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ticketsKey }),
        queryClient.invalidateQueries({ queryKey: ticketKey(ticketId) }),
      ]),
  });
}
