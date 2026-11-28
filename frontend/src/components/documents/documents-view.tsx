"use client";

import { AnimatePresence } from "motion/react";
import { TriangleAlert, X } from "lucide-react";
import { useCallback, useState } from "react";
import { Card } from "@/components/ui/card";
import { useCourseDocuments, useDeleteDocument } from "@/lib/api/hooks/use-documents";
import { useDocumentUploads } from "@/lib/hooks/use-document-uploads";
import { Dropzone } from "./dropzone";
import { DocumentList } from "./document-list";
import { UploadItem } from "./upload-item";

/** Upload and list the documents of one subject. They feed the tutor of that subject only. */
export function DocumentsView({ courseId }: { courseId: string }) {
  const [rejections, setRejections] = useState<string[]>([]);
  const [announcement, setAnnouncement] = useState("");

  const onUploaded = useCallback((filename: string) => setAnnouncement(`«${filename}» se subió correctamente.`), []);
  const { entries, addFiles, remove, retry } = useDocumentUploads({ courseId, onUploaded });
  const documents = useCourseDocuments(courseId);
  const deletion = useDeleteDocument(courseId);

  function handleDelete(doc: { document_id: string; filename: string; title?: string | null }) {
    setAnnouncement("");
    deletion.mutate(doc.document_id, {
      onSuccess: () => setAnnouncement(`«${doc.title ?? doc.filename}» se eliminó.`),
    });
  }

  function handleFiles(files: File[]) {
    setAnnouncement("");
    setRejections(addFiles(files));
  }

  return (
    <div className="space-y-6">
      <Dropzone onFiles={handleFiles} />

      {rejections.length > 0 && (
        <div role="alert" className="flex items-start gap-3 rounded-3xl border border-danger/40 bg-card p-4 shadow-card">
          <TriangleAlert className="mt-0.5 size-5 shrink-0 text-danger" aria-hidden />
          <ul className="min-w-0 flex-1 space-y-1 text-sm">
            {rejections.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => setRejections([])}
            aria-label="Cerrar aviso"
            className="grid size-8 shrink-0 place-items-center rounded-lg text-muted hover:text-fg"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      )}

      {entries.length > 0 && (
        <ul className="space-y-3" aria-label="Subidas en curso">
          <AnimatePresence initial={false}>
            {entries.map((entry) => (
              <UploadItem key={entry.id} entry={entry} onRemove={remove} onRetry={retry} />
            ))}
          </AnimatePresence>
        </ul>
      )}

      <Card className="px-5 py-2">
        <div className="flex items-baseline justify-between gap-3 pb-1 pt-3">
          <h3 className="text-lg">Subidos</h3>
          {documents.data && (
            <span className="text-sm text-muted">
              {documents.data.documents.length}{" "}
              {documents.data.documents.length === 1 ? "documento" : "documentos"}
            </span>
          )}
        </div>
        <DocumentList
          documents={documents.data?.documents}
          isLoading={documents.isPending}
          errorMessage={documents.isError ? documents.error.message : null}
          onRetry={() => void documents.refetch()}
          onDelete={handleDelete}
          deletingId={deletion.isPending ? deletion.variables : null}
        />
        {deletion.isError && (
          <p role="alert" className="flex items-start gap-2 pb-3 text-sm text-ink-danger">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            No se pudo eliminar el documento. {deletion.error.message}
          </p>
        )}
      </Card>

      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>
    </div>
  );
}
