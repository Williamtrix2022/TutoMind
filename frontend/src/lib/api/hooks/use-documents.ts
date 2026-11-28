import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../client";
import { toApiError } from "../errors";
import { coursesKey } from "./use-courses";

export const documentsKey = (courseId: string) => ["course-documents", courseId] as const;

/** Lista los documentos del curso. Consulta cada 3 s mientras alguno se esté indexando. */
export function useCourseDocuments(courseId: string) {
  return useQuery({
    queryKey: documentsKey(courseId),
    queryFn: async () => {
      const { data, error, response } = await api.GET("/api/v1/courses/{course_id}/documents", {
        params: { path: { course_id: courseId } },
      });
      if (!data) throw toApiError(error, response.status);
      return data;
    },
    refetchInterval: (query) =>
      query.state.data?.documents.some((d) => d.status === "queued" || d.status === "processing") ? 3000 : false,
  });
}

/** Deletes the document and its fragments: the tutor stops using it. */
export function useDeleteDocument(courseId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (documentId: string) => {
      const { error, response } = await api.DELETE("/api/v1/courses/{course_id}/documents/{document_id}", {
        params: { path: { course_id: courseId, document_id: documentId } },
      });
      if (!response.ok) throw toApiError(error, response.status);
    },
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: documentsKey(courseId) }),
        queryClient.invalidateQueries({ queryKey: coursesKey }),
      ]),
  });
}
