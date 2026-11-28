"use client";

import { motion } from "motion/react";
import { BookOpen, CircleAlert, Plus } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import type { Course } from "@/lib/api/hooks/use-courses";
import { useCourseContext } from "@/lib/hooks/use-course-context";
import { spring, tap } from "@/lib/motion";
import { CoursePicker } from "./course-picker";

interface CourseScopeProps {
  title: string;
  description?: string;
  /** Small line above the title (for example, the greeting). */
  eyebrow?: ReactNode;
  /** Large title, for the home screen. */
  hero?: boolean;
  /** The screen body for the chosen subject. */
  children: (course: Course) => ReactNode;
}

/**
 * Header of a teacher screen with the subject selector. It resolves the subject first and only
 * then renders the body, so the body's queries always have a subject.
 */
export function CourseScope({ title, description, eyebrow, hero = false, children }: CourseScopeProps) {
  const { query, courses, course, select } = useCourseContext();

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className={hero ? "space-y-3" : "space-y-1"}>
          {eyebrow}
          <h1 className={hero ? "text-4xl leading-[1.05] md:text-5xl" : "text-3xl md:text-4xl"}>{title}</h1>
          {description && <p className="max-w-prose text-sm text-muted">{description}</p>}
        </div>
        {courses && course && <CoursePicker courses={courses} value={course.id} onChange={select} />}
      </header>

      {course ? (
        children(course)
      ) : query.isError ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-3xl border border-danger/40 bg-card p-5 shadow-card">
          <CircleAlert className="size-5 shrink-0 text-ink-danger" aria-hidden />
          <p className="min-w-0 flex-1 text-sm">No pudimos cargar tus materias. {query.error.message}</p>
          <motion.button
            type="button"
            whileTap={tap}
            onClick={() => void query.refetch()}
            className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-on-primary"
          >
            Reintentar
          </motion.button>
        </div>
      ) : courses ? (
        <NoCourses />
      ) : (
        <div className="h-64 animate-pulse rounded-3xl bg-line" aria-busy aria-label="Cargando materias" />
      )}
    </div>
  );
}

function NoCourses() {
  return (
    <Card className="flex flex-col items-start gap-4 p-8">
      <span className="grid size-12 place-items-center rounded-2xl bg-primary/15 text-primary">
        <BookOpen className="size-6" aria-hidden />
      </span>
      <div className="space-y-1">
        <p className="font-semibold">Aún no tienes materias</p>
        <p className="max-w-prose text-sm text-muted">
          Crea tu primera materia y comparte su código: tus estudiantes se unen con él y tú apruebas a cada uno.
        </p>
      </div>
      <motion.div whileTap={tap} transition={spring}>
        <Link
          href="/materias"
          className="inline-flex items-center gap-2 rounded-2xl bg-primary px-5 py-3 text-sm font-semibold text-on-primary"
        >
          <Plus className="size-4" aria-hidden />
          Crear materia
        </Link>
      </motion.div>
    </Card>
  );
}
