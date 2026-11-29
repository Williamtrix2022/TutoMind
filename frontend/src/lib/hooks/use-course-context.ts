"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { useCourses } from "@/lib/api/hooks/use-courses";
import type { Course } from "@/lib/api/hooks/use-courses";
import { readSelectedCourse, subscribeSelectedCourse, writeSelectedCourse } from "@/lib/course-selection";
import { useApp } from "@/lib/providers/app-providers";

interface Options {
  /** Students only use the tutor in subjects whose teacher approved them. */
  approvedOnly?: boolean;
}

/**
 * The subject the current screen works on. It is shared by every screen and remembered per
 * user; when the remembered subject is gone, the first available one is used.
 */
export function useCourseContext({ approvedOnly = false }: Options = {}) {
  const { user } = useApp();
  const userId = user?.id ?? null;
  const query = useCourses();

  const all = query.data?.courses;
  const courses = useMemo<Course[] | undefined>(
    () => (approvedOnly ? all?.filter((c) => c.enrollment_status === "approved") : all),
    [all, approvedOnly],
  );

  const stored = useSyncExternalStore(
    subscribeSelectedCourse,
    () => (userId ? readSelectedCourse(userId) : null),
    () => null,
  );

  const course = courses?.find((c) => c.id === stored) ?? courses?.[0] ?? null;

  const select = useCallback(
    (courseId: string) => {
      if (userId) writeSelectedCourse(userId, courseId);
    },
    [userId],
  );

  return { query, courses, course, select };
}
