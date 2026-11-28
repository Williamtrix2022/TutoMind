"use client";

import { CourseScope } from "@/components/courses/course-scope";
import { DocumentsView } from "./documents-view";

export function DocumentsScreen() {
  return (
    <CourseScope
      title="Documentos de la materia"
      description="Lo que subas alimenta al tutor de esta materia. Cada archivo tarda un momento en indexarse antes de poder usarse."
    >
      {(course) => <DocumentsView key={course.id} courseId={course.id} />}
    </CourseScope>
  );
}
