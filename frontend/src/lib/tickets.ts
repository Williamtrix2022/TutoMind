import type { components } from "@/lib/api/schema";

type Reason = components["schemas"]["Ticket"]["reason"];

/** Why the tutor sent the request to the teacher, in the teacher's words. */
export const REASON_LABEL: Record<Reason, string> = {
  student_requested: "Lo pidió el estudiante",
  persistent_frustration: "Frustración persistente",
  repeated_failure: "Varios intentos sin entender",
};

const dateTime = new Intl.DateTimeFormat("es", { dateStyle: "medium", timeStyle: "short" });

export function formatDateTime(iso: string): string {
  return dateTime.format(new Date(iso));
}
