"use client";

import { AnimatePresence, motion } from "motion/react";
import { CircleCheck, LoaderCircle, LogIn } from "lucide-react";
import { useId, useState } from "react";
import type { FormEvent } from "react";
import { Card } from "@/components/ui/card";
import { ApiError } from "@/lib/api/errors";
import { useCourses, useRequestEnrollment } from "@/lib/api/hooks/use-courses";
import type { Course } from "@/lib/api/hooks/use-courses";
import { ENROLLMENT_STYLE } from "@/lib/courses";
import { spring, tap } from "@/lib/motion";

const JOIN_ERRORS: Record<string, string> = {
  invalid_join_code: "No encontramos una materia con ese código. Revísalo con tu docente.",
  already_requested: "Ya pediste unirte a esa materia. Tu docente aún debe responder.",
  already_enrolled: "Ya estás inscrito en esa materia.",
};

function joinErrorMessage(error: Error): string {
  return (error instanceof ApiError && JOIN_ERRORS[error.code]) || error.message;
}

/** Student: the subjects they asked to join, with their status, and the join-by-code form. */
export function StudentCourses({ title = "Tus materias" }: { title?: string }) {
  const courses = useCourses();
  const list = courses.data?.courses ?? [];

  return (
    <Card className="space-y-5">
      <div className="space-y-1">
        <h2 className="text-xl">{title}</h2>
        <p className="text-sm text-muted">
          Pide a tu docente el código de la materia. Cuando apruebe tu solicitud podrás usar el tutor en ella.
        </p>
      </div>

      <JoinCourseForm />

      {courses.isError ? (
        <p role="alert" className="text-sm text-ink-danger">
          No pudimos cargar tus materias. {courses.error.message}
        </p>
      ) : courses.isPending ? (
        <div className="h-16 animate-pulse rounded-2xl bg-line" aria-busy aria-label="Cargando materias" />
      ) : list.length > 0 ? (
        <ul className="divide-y divide-line" aria-label="Materias a las que te uniste">
          {list.map((course) => (
            <CourseStatusRow key={course.id} course={course} />
          ))}
        </ul>
      ) : null}
    </Card>
  );
}

function CourseStatusRow({ course }: { course: Course }) {
  const status = course.enrollment_status ?? "pending";
  const style = ENROLLMENT_STYLE[status];
  const Icon = style.icon;

  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-3">
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold">{course.name}</p>
        <p className="truncate text-xs text-muted">
          {status === "rejected" ? "Si fue un error, vuelve a pedirlo con el código." : `Docente: ${course.teacher_name}`}
        </p>
      </div>
      <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${style.pill}`}>
        <Icon className="size-3.5" aria-hidden />
        {style.label}
      </span>
    </li>
  );
}

function JoinCourseForm() {
  const join = useRequestEnrollment();
  const id = useId();
  const [code, setCode] = useState("");
  const [joined, setJoined] = useState<Course | null>(null);
  const [touched, setTouched] = useState(false);
  const empty = touched && !code.trim();

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (!code.trim() || join.isPending) return;
    setJoined(null);
    join.mutate(code, {
      onSuccess: (course) => {
        setCode("");
        setTouched(false);
        setJoined(course);
      },
    });
  }

  const error = empty ? "Escribe el código que te dio tu docente." : join.isError ? joinErrorMessage(join.error) : null;

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-2">
      <label htmlFor={id} className="text-sm font-semibold">
        Unirme a una materia
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id={id}
          value={code}
          onChange={(e) => {
            setCode(e.target.value);
            if (join.isError) join.reset();
          }}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={24}
          placeholder="Código de la materia"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`min-w-0 flex-1 rounded-2xl border bg-canvas px-4 py-3 text-base font-semibold uppercase tracking-[0.12em] outline-none transition-colors placeholder:font-normal placeholder:normal-case placeholder:tracking-normal placeholder:text-muted focus:border-primary ${
            error ? "border-danger" : "border-line"
          }`}
        />
        <motion.button
          type="submit"
          disabled={join.isPending}
          whileTap={tap}
          transition={spring}
          className="inline-flex items-center justify-center gap-2 rounded-2xl bg-primary px-5 py-3 font-semibold text-on-primary disabled:opacity-70"
        >
          {join.isPending ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <LogIn className="size-4" aria-hidden />}
          Unirme
        </motion.button>
      </div>
      {error && (
        <p id={`${id}-error`} role="alert" className="text-sm text-ink-danger">
          {error}
        </p>
      )}
      <AnimatePresence initial={false}>
        {joined && (
          <motion.p
            role="status"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={spring}
            className="flex items-start gap-2 rounded-2xl bg-success/15 p-3 text-sm"
          >
            <CircleCheck className="mt-0.5 size-4 shrink-0 text-ink-success" aria-hidden />
            <span>
              Pediste unirte a <span className="font-semibold">{joined.name}</span>. {joined.teacher_name} debe aprobar tu
              solicitud antes de que puedas usar el tutor.
            </span>
          </motion.p>
        )}
      </AnimatePresence>
    </form>
  );
}
