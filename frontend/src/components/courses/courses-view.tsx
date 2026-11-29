"use client";

import { motion } from "motion/react";
import { ArrowUpRight, CircleAlert, FileText, Hourglass, LoaderCircle, Plus, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { useCourses, useCreateCourse } from "@/lib/api/hooks/use-courses";
import type { Course } from "@/lib/api/hooks/use-courses";
import { plural } from "@/lib/courses";
import { useCourseContext } from "@/lib/hooks/use-course-context";
import { spring, tap } from "@/lib/motion";
import { JoinCode } from "./join-code";

/** Teacher: their subjects, each with its join code, and a form to create a new one. */
export function CoursesView() {
  const courses = useCourses();
  const list = courses.data?.courses;

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-3xl md:text-4xl">Materias</h1>
        <p className="max-w-prose text-sm text-muted">
          Crea tus materias y comparte su código. Tú decides quién entra, y el tutor responde solo con los documentos de
          cada una.
        </p>
      </header>

      <CreateCourseForm />

      {courses.isError ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-3xl border border-danger/40 bg-card p-5 shadow-card">
          <CircleAlert className="size-5 shrink-0 text-ink-danger" aria-hidden />
          <p className="min-w-0 flex-1 text-sm">No pudimos cargar tus materias. {courses.error.message}</p>
          <motion.button
            type="button"
            whileTap={tap}
            onClick={() => void courses.refetch()}
            className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-on-primary"
          >
            Reintentar
          </motion.button>
        </div>
      ) : !list ? (
        <div className="grid gap-5 sm:grid-cols-2" aria-busy aria-label="Cargando materias">
          <div className="h-52 animate-pulse rounded-3xl bg-line" />
          <div className="h-52 animate-pulse rounded-3xl bg-line" />
        </div>
      ) : list.length === 0 ? (
        <p className="text-sm text-muted">Aún no tienes materias. Escribe el nombre de la primera para empezar.</p>
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2">
          {list.map((course) => (
            <CourseCard key={course.id} course={course} />
          ))}
        </ul>
      )}
    </div>
  );
}

function CreateCourseForm() {
  const router = useRouter();
  const create = useCreateCourse();
  const { select } = useCourseContext();
  const id = useId();
  const [name, setName] = useState("");
  const [touched, setTouched] = useState(false);
  const empty = touched && !name.trim();

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (!name.trim() || create.isPending) return;
    create.mutate(name.trim(), {
      onSuccess: (course) => {
        setName("");
        setTouched(false);
        select(course.id);
        // Next steps happen in the subject: share its code and upload its documents.
        router.push(`/materias/${course.id}`);
      },
    });
  }

  const error = empty ? "Escribe el nombre de la materia." : create.isError ? create.error.message : null;

  return (
    <Card>
      <form onSubmit={onSubmit} noValidate className="space-y-2">
        <label htmlFor={id} className="text-sm font-semibold">
          Nueva materia
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id={id}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (create.isError) create.reset();
            }}
            maxLength={120}
            placeholder="Por ejemplo, Cálculo Diferencial"
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${id}-error` : undefined}
            className={`min-w-0 flex-1 rounded-2xl border bg-canvas px-4 py-3 text-base outline-none transition-colors placeholder:text-muted focus:border-primary ${
              error ? "border-danger" : "border-line"
            }`}
          />
          <motion.button
            type="submit"
            disabled={create.isPending}
            whileTap={tap}
            transition={spring}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-primary px-5 py-3 font-semibold text-on-primary disabled:opacity-70"
          >
            {create.isPending ? (
              <LoaderCircle className="size-4 animate-spin" aria-hidden />
            ) : (
              <Plus className="size-4" aria-hidden />
            )}
            Crear materia
          </motion.button>
        </div>
        {error && (
          <p id={`${id}-error`} role="alert" className="text-sm text-ink-danger">
            {error}
          </p>
        )}
      </form>
    </Card>
  );
}

function Count({ icon, children, tone = "neutral" }: { icon: ReactNode; children: ReactNode; tone?: "neutral" | "attention" }) {
  return (
    <li
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
        tone === "attention" ? "bg-highlight/25 text-ink-caution" : "bg-fg/10 text-muted"
      }`}
    >
      {icon}
      {children}
    </li>
  );
}

function CourseCard({ course }: { course: Course }) {
  const students = course.student_count ?? 0;
  const pending = course.pending_count ?? 0;
  const documents = course.document_count ?? 0;
  const href = `/materias/${course.id}`;

  return (
    <li>
      <Card className="flex h-full flex-col gap-5">
        <h2 className="text-xl leading-snug">
          <Link href={href} className="hover:text-ink-primary">
            {course.name}
          </Link>
        </h2>

        {course.join_code && (
          <div className="space-y-1">
            <p className="text-xs font-semibold text-muted">Código para unirse</p>
            <JoinCode code={course.join_code} />
          </div>
        )}

        <ul className="flex flex-wrap gap-2" aria-label="Resumen">
          <Count icon={<Users className="size-3.5" aria-hidden />}>{plural(students, "estudiante", "estudiantes")}</Count>
          {pending > 0 && (
            <Count tone="attention" icon={<Hourglass className="size-3.5" aria-hidden />}>
              {plural(pending, "solicitud pendiente", "solicitudes pendientes")}
            </Count>
          )}
          <Count icon={<FileText className="size-3.5" aria-hidden />}>{plural(documents, "documento", "documentos")}</Count>
        </ul>

        <motion.div whileTap={tap} transition={spring} className="mt-auto self-start">
          <Link
            href={href}
            className="group inline-flex items-center gap-1.5 rounded-xl py-1.5 text-sm font-semibold text-ink-primary hover:text-fg"
          >
            {pending > 0 ? "Revisar solicitudes" : "Gestionar materia"}
            <ArrowUpRight
              className="size-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
              aria-hidden
            />
          </Link>
        </motion.div>
      </Card>
    </li>
  );
}
