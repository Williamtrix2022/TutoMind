"use client";

import { motion } from "motion/react";
import { ArrowLeft, Check, ChevronDown, CircleAlert, LoaderCircle, Pencil, RefreshCw, UserMinus, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useState } from "react";
import type { FormEvent } from "react";
import { DocumentsView } from "@/components/documents/documents-view";
import { Card } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import {
  useCourseEnrollments,
  useCourses,
  useDecideEnrollment,
  useRegenerateJoinCode,
  useRenameCourse,
} from "@/lib/api/hooks/use-courses";
import type { Course, Enrollment } from "@/lib/api/hooks/use-courses";
import { plural } from "@/lib/courses";
import { useCourseContext } from "@/lib/hooks/use-course-context";
import { spring, tap } from "@/lib/motion";
import { EnrollmentRow } from "./enrollment-row";
import { JoinCode } from "./join-code";

function BackLink() {
  return (
    <Link href="/materias" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-fg">
      <ArrowLeft className="size-4" aria-hidden />
      Materias
    </Link>
  );
}

/** One subject: its join code, who asked to join, its students and its documents. */
export function CourseDetailView({ courseId }: { courseId: string }) {
  const courses = useCourses();
  const course = courses.data?.courses.find((c) => c.id === courseId);
  const { select } = useCourseContext();
  const foundId = course?.id;

  // Opening a subject makes it the one the other screens show.
  useEffect(() => {
    if (foundId) select(foundId);
  }, [foundId, select]);

  if (!course) {
    return (
      <div className="space-y-6">
        <BackLink />
        {courses.isError ? (
          <p role="alert" className="text-sm text-ink-danger">
            No pudimos cargar la materia. {courses.error.message}
          </p>
        ) : courses.data ? (
          <Card className="space-y-1 p-8">
            <h1 className="text-2xl">No encontramos esta materia</h1>
            <p className="text-sm text-muted">Puede que se haya eliminado o que pertenezca a otro docente.</p>
          </Card>
        ) : (
          <div className="h-64 animate-pulse rounded-3xl bg-line" aria-busy aria-label="Cargando materia" />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <BackLink />
      <CourseTitle course={course} />
      <CodeCard course={course} />
      <Enrollments courseId={course.id} />
      <section aria-labelledby="docs-title" className="space-y-4">
        <div className="space-y-1">
          <h2 id="docs-title" className="text-xl">
            Documentos
          </h2>
          <p className="max-w-prose text-sm text-muted">
            El tutor de esta materia responde solo con estos archivos. Cada uno tarda un momento en indexarse.
          </p>
        </div>
        <DocumentsView courseId={course.id} />
      </section>
    </div>
  );
}

function CourseTitle({ course }: { course: Course }) {
  const rename = useRenameCourse(course.id);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(course.name);
  const id = useId();

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const next = name.trim();
    if (!next || rename.isPending) return;
    if (next === course.name) {
      setEditing(false);
      return;
    }
    rename.mutate(next, { onSuccess: () => setEditing(false) });
  }

  if (!editing) {
    return (
      <div className="flex items-start gap-2">
        <h1 className="min-w-0 text-3xl md:text-4xl">{course.name}</h1>
        <motion.button
          type="button"
          whileTap={tap}
          transition={spring}
          onClick={() => {
            setName(course.name);
            rename.reset();
            setEditing(true);
          }}
          aria-label="Cambiar el nombre"
          title="Cambiar el nombre"
          className="mt-1 grid size-10 shrink-0 place-items-center rounded-xl text-muted hover:bg-card hover:text-fg"
        >
          <Pencil className="size-4" aria-hidden />
        </motion.button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-2">
      <label htmlFor={id} className="sr-only">
        Nombre de la materia
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id={id}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && setEditing(false)}
          maxLength={120}
          autoFocus
          className="min-w-0 flex-1 rounded-2xl border border-line bg-canvas px-4 py-3 text-xl font-bold outline-none focus:border-primary"
        />
        <div className="flex gap-2">
          <motion.button
            type="button"
            whileTap={tap}
            transition={spring}
            onClick={() => setEditing(false)}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl border border-line px-4 py-3 text-sm font-semibold text-muted hover:text-fg sm:flex-none"
          >
            <X className="size-4" aria-hidden />
            Cancelar
          </motion.button>
          <motion.button
            type="submit"
            disabled={rename.isPending || !name.trim()}
            whileTap={tap}
            transition={spring}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-primary px-4 py-3 text-sm font-semibold text-on-primary disabled:opacity-60 sm:flex-none"
          >
            {rename.isPending ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}
            Guardar
          </motion.button>
        </div>
      </div>
      {rename.isError && (
        <p role="alert" className="text-sm text-ink-danger">
          {rename.error.message}
        </p>
      )}
    </form>
  );
}

function CodeCard({ course }: { course: Course }) {
  const regenerate = useRegenerateJoinCode(course.id);

  return (
    <Card className="space-y-4 p-6">
      <div className="space-y-1">
        <h2 className="text-lg">Código para unirse</h2>
        <p className="max-w-prose text-sm text-muted">
          Compártelo con tus estudiantes. Cada solicitud llega aquí y solo entra quien tú apruebes.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        {course.join_code ? <JoinCode code={course.join_code} size="lg" /> : <p className="text-sm text-muted">Sin código</p>}
        <ConfirmButton
          label="Generar otro código"
          question="El código actual dejará de servir. Tus estudiantes conservan su acceso."
          confirmLabel="Generar"
          tone="neutral"
          icon={RefreshCw}
          pending={regenerate.isPending}
          onConfirm={() => regenerate.mutate()}
        />
      </div>
      {regenerate.isError && (
        <p role="alert" className="text-sm text-ink-danger">
          No se pudo generar otro código. {regenerate.error.message}
        </p>
      )}
    </Card>
  );
}

function Enrollments({ courseId }: { courseId: string }) {
  const enrollments = useCourseEnrollments(courseId);
  const decide = useDecideEnrollment(courseId);
  const [showRejected, setShowRejected] = useState(false);

  const all = enrollments.data?.enrollments ?? [];
  const pending = all.filter((e) => e.status === "pending");
  const approved = all.filter((e) => e.status === "approved");
  const rejected = all.filter((e) => e.status === "rejected");

  const busy = (enrollment: Enrollment) => decide.isPending && decide.variables?.studentId === enrollment.student_id;

  if (enrollments.isPending) {
    return (
      <div className="grid gap-5 lg:grid-cols-2" aria-busy aria-label="Cargando estudiantes">
        <div className="h-40 animate-pulse rounded-3xl bg-line" />
        <div className="h-40 animate-pulse rounded-3xl bg-line" />
      </div>
    );
  }

  if (enrollments.isError) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 rounded-3xl border border-danger/40 bg-card p-5 shadow-card">
        <CircleAlert className="size-5 shrink-0 text-ink-danger" aria-hidden />
        <p className="min-w-0 flex-1 text-sm">No pudimos cargar los estudiantes. {enrollments.error.message}</p>
        <motion.button
          type="button"
          whileTap={tap}
          onClick={() => void enrollments.refetch()}
          className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-on-primary"
        >
          Reintentar
        </motion.button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {decide.isError && (
        <p role="alert" className="flex items-start gap-2 text-sm text-ink-danger">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          No se pudo guardar tu decisión. {decide.error.message}
        </p>
      )}
      <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
        <Card className={pending.length > 0 ? "border-highlight/60" : ""}>
          <h2 className="text-lg">
            Solicitudes pendientes
            {pending.length > 0 && <span className="ml-2 text-base text-ink-caution">{pending.length}</span>}
          </h2>
          {pending.length === 0 ? (
            <p className="pt-2 text-sm text-muted">No hay solicitudes por revisar.</p>
          ) : (
            <ul className="divide-y divide-line">
              {pending.map((enrollment) => (
                  <EnrollmentRow
                    key={enrollment.student_id}
                    enrollment={enrollment}
                    actions={
                      busy(enrollment) ? (
                        <LoaderCircle className="size-5 animate-spin text-muted" aria-label="Guardando" />
                      ) : (
                        <>
                          <motion.button
                            type="button"
                            whileTap={tap}
                            transition={spring}
                            disabled={decide.isPending}
                            onClick={() => decide.mutate({ studentId: enrollment.student_id, status: "rejected" })}
                            className="rounded-xl border border-line px-3 py-2 text-sm font-semibold text-muted hover:text-fg disabled:opacity-50"
                          >
                            Rechazar
                          </motion.button>
                          <motion.button
                            type="button"
                            whileTap={tap}
                            transition={spring}
                            disabled={decide.isPending}
                            onClick={() => decide.mutate({ studentId: enrollment.student_id, status: "approved" })}
                            className="rounded-xl bg-primary px-3 py-2 text-sm font-semibold text-on-primary disabled:opacity-50"
                          >
                            Aprobar
                          </motion.button>
                        </>
                      )
                    }
                  />
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <h2 className="text-lg">
            Estudiantes
            <span className="ml-2 text-base text-muted">{approved.length}</span>
          </h2>
          {approved.length === 0 ? (
            <p className="pt-2 text-sm text-muted">Cuando apruebes una solicitud, el estudiante aparecerá aquí.</p>
          ) : (
            <ul className="divide-y divide-line">
              {approved.map((enrollment) => (
                <EnrollmentRow
                  key={enrollment.student_id}
                  enrollment={enrollment}
                  actions={
                    <ConfirmButton
                      label={`Retirar el acceso de ${enrollment.name}`}
                      question="¿Retirar su acceso? Dejará de usar el tutor de esta materia."
                      confirmLabel="Retirar"
                      icon={UserMinus}
                      iconOnly
                      pending={busy(enrollment)}
                      onConfirm={() => decide.mutate({ studentId: enrollment.student_id, status: "rejected" })}
                    />
                  }
                />
              ))}
            </ul>
          )}

          {rejected.length > 0 && (
            <div className="border-t border-line pt-3">
              <motion.button
                type="button"
                whileTap={tap}
                aria-expanded={showRejected}
                onClick={() => setShowRejected((open) => !open)}
                className="inline-flex items-center gap-1.5 rounded-xl py-1.5 text-sm font-semibold text-muted hover:text-fg"
              >
                {plural(rejected.length, "solicitud rechazada", "solicitudes rechazadas")}
                <motion.span animate={{ rotate: showRejected ? 180 : 0 }} transition={spring} className="grid">
                  <ChevronDown className="size-4" aria-hidden />
                </motion.span>
              </motion.button>
              {showRejected && (
                <ul className="divide-y divide-line">
                  {rejected.map((enrollment) => (
                    <EnrollmentRow
                      key={enrollment.student_id}
                      enrollment={enrollment}
                      actions={
                        <motion.button
                          type="button"
                          whileTap={tap}
                          transition={spring}
                          disabled={decide.isPending}
                          onClick={() => decide.mutate({ studentId: enrollment.student_id, status: "approved" })}
                          className="rounded-xl border border-line px-3 py-2 text-sm font-semibold text-muted hover:text-fg disabled:opacity-50"
                        >
                          {busy(enrollment) ? "Guardando…" : "Aprobar"}
                        </motion.button>
                      }
                    />
                  ))}
                </ul>
              )}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
