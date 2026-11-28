import { useQuery } from "@tanstack/react-query";
import { api } from "../client";
import { toApiError } from "../errors";
import type { components } from "../schema";

export type Course = components["schemas"]["Course"];

export const coursesKey = ["my-courses"] as const;

/** Teacher: the subjects they own. Student: the subjects they asked to join, with the request status. */
export function useCourses() {
  return useQuery({
    queryKey: coursesKey,
    queryFn: async () => {
      const { data, error, response } = await api.GET("/api/v1/courses");
      if (!data) throw toApiError(error, response.status);
      return data;
    },
  });
}
