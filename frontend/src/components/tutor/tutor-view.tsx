"use client";

import { useQueryClient } from "@tanstack/react-query";
import { motion } from "motion/react";
import { CircleAlert, Hourglass, KeyRound } from "lucide-react";
import { useCallback } from "react";
import type { ReactNode } from "react";
import { StudentCourses } from "@/components/courses/student-courses";
import { Card } from "@/components/ui/card";
import { coursesKey } from "@/lib/api/hooks/use-courses";
import { useCourseContext } from "@/lib/hooks/use-course-context";
import { tap } from "@/lib/motion";
import { useApp } from "@/lib/providers/app-providers";
import { TutorChat } from "./tutor-chat";
import { TutorOrb } from "./tutor-orb";

/** Resolves the student's approved subjects before opening the chat. */
export function TutorView({ initialQuestion }: { initialQuestion?: string }) {
  const { role } = useApp();
  const queryClient = useQueryClient();
  const { query, courses, course, select } = useCourseContext({ approvedOnly: true });

  // The server is the source of truth: a refused subject means our list is stale.
  const onAccessDenied = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: coursesKey });
  }, [queryClient]);

  if (role !== "student") {
    return (
      <TutorNotice
        icon={<KeyRound className="size-6" aria-hidden />}
        title="El tutor es para tus estudiantes"
        text="Ellos lo usan con los documentos que subes a cada materia."
      />
    );
  }

  if (course && courses) {
    return (
      <TutorChat
        initialQuestion={initialQuestion}
        course={course}
        courses={courses}
        onCourseChange={select}
        onAccessDenied={onAccessDenied}
      />
    );
  }

  if (query.isError) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl md:text-4xl">Tutor</h1>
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
      </div>
    );
  }

  if (!query.data) {
    return (
      <div className="grid min-h-[50dvh] place-items-center" role="status" aria-label="Cargando tus materias">
        <TutorOrb active className="size-12" />
      </div>
    );
  }

  const waiting = query.data.courses.some((c) => c.enrollment_status === "pending");
  return (
    <TutorNotice
      icon={<Hourglass className="size-6" aria-hidden />}
      title={waiting ? "Tu docente aún no aprueba tu solicitud" : "Únete a una materia para usar el tutor"}
      text={
        waiting
          ? "El tutor responde con el material de cada materia. Podrás usarlo en cuanto tu docente confirme que perteneces a su clase."
          : "El tutor responde con el material que sube tu docente. Pídele el código de la materia para unirte."
      }
    >
      <StudentCourses title="Tus solicitudes" />
    </TutorNotice>
  );
}

interface TutorNoticeProps {
  icon: ReactNode;
  title: string;
  text: string;
  children?: ReactNode;
}

function TutorNotice({ icon, title, text, children }: TutorNoticeProps) {
  return (
    <div className="space-y-6">
      <h1 className="text-3xl md:text-4xl">Tutor</h1>
      <Card className="flex flex-col items-start gap-4 p-8">
        <span className="grid size-12 place-items-center rounded-2xl bg-glow/25 text-glow">{icon}</span>
        <div className="space-y-1">
          <h2 className="text-xl">{title}</h2>
          <p className="max-w-prose text-sm text-muted">{text}</p>
        </div>
      </Card>
      {children}
    </div>
  );
}
