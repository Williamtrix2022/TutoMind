import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../client";
import { toApiError } from "../errors";
import type { components } from "../schema";

export type Course = components["schemas"]["Course"];
export type Enrollment = components["schemas"]["Enrollment"];
export type EnrollmentDecision = components["schemas"]["EnrollmentDecision"]["status"];

export const coursesKey = ["my-courses"] as const;
export const enrollmentsKey = (courseId: string) => ["course-enrollments", courseId] as const;

/** Live panels refresh every minute, only while the tab is visible. */
export const LIVE_REFRESH = { refetchInterval: 60_000, refetchIntervalInBackground: false } as const;

/**
 * Teacher: the subjects they own, with join code and counts. Student: the subjects they asked to
 * join, with the request status. Refreshes on its own so pending requests and approvals show up.
 */
export function useCourses({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: coursesKey,
    enabled,
    ...LIVE_REFRESH,
    queryFn: async () => {
      const { data, error, response } = await api.GET("/api/v1/courses");
      if (!data) throw toApiError(error, response.status);
      return data;
    },
  });
}

export function useCreateCourse() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (name: string) => {
      const { data, error, response } = await api.POST("/api/v1/courses", { body: { name } });
      if (!data) throw toApiError(error, response.status);
      return data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: coursesKey }),
  });
}

export function useRenameCourse(courseId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (name: string) => {
      const { data, error, response } = await api.PATCH("/api/v1/courses/{course_id}", {
        params: { path: { course_id: courseId } },
        body: { name },
      });
      if (!data) throw toApiError(error, response.status);
      return data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: coursesKey }),
  });
}

/** The previous code stops working; enrolled students keep their access. */
export function useRegenerateJoinCode(courseId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data, error, response } = await api.POST("/api/v1/courses/{course_id}/join-code", {
        params: { path: { course_id: courseId } },
      });
      if (!data) throw toApiError(error, response.status);
      return data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: coursesKey }),
  });
}

/** A student asks to join with the code; the teacher approves or rejects later. */
export function useRequestEnrollment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (joinCode: string) => {
      // The server ignores case, spaces and dashes; spaces are dropped here to fit its length limit.
      const { data, error, response } = await api.POST("/api/v1/enrollments", {
        body: { join_code: joinCode.replace(/\s+/g, "") },
      });
      if (!data) throw toApiError(error, response.status);
      return data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: coursesKey }),
  });
}

/** Requests and students of one subject (owner only), pending first. */
export function useCourseEnrollments(courseId: string) {
  return useQuery({
    queryKey: enrollmentsKey(courseId),
    placeholderData: keepPreviousData,
    ...LIVE_REFRESH,
    queryFn: async () => {
      const { data, error, response } = await api.GET("/api/v1/courses/{course_id}/enrollments", {
        params: { path: { course_id: courseId } },
      });
      if (!data) throw toApiError(error, response.status);
      return data;
    },
  });
}

/** Approve, reject, or (with `rejected` on an approved student) withdraw access. */
export function useDecideEnrollment(courseId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ studentId, status }: { studentId: string; status: EnrollmentDecision }) => {
      const { data, error, response } = await api.PATCH("/api/v1/courses/{course_id}/enrollments/{student_id}", {
        params: { path: { course_id: courseId, student_id: studentId } },
        body: { status },
      });
      if (!data) throw toApiError(error, response.status);
      return data;
    },
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: enrollmentsKey(courseId) }),
        queryClient.invalidateQueries({ queryKey: coursesKey }),
        queryClient.invalidateQueries({ queryKey: ["course-risk", courseId] }),
      ]),
  });
}
