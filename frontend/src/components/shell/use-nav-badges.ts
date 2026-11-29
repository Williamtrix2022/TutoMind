"use client";

import { useCourses } from "@/lib/api/hooks/use-courses";
import { useTickets } from "@/lib/api/hooks/use-tickets";
import { useApp } from "@/lib/providers/app-providers";

/** Counts that need the teacher's attention, by nav item: open help requests and pending join requests. */
export function useNavBadges(): Partial<Record<string, number>> {
  const { role } = useApp();
  const teacher = role === "teacher";
  const tickets = useTickets("open", { enabled: teacher });
  const courses = useCourses({ enabled: teacher });
  if (!teacher) return {};
  return {
    "/solicitudes": tickets.data?.tickets.length ?? 0,
    "/materias": courses.data?.courses.reduce((sum, c) => sum + (c.pending_count ?? 0), 0) ?? 0,
  };
}
