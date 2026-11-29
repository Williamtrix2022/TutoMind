"use client";

import { BookOpen, ChevronDown } from "lucide-react";
import { useId } from "react";
import type { Course } from "@/lib/api/hooks/use-courses";

interface CoursePickerProps {
  courses: Course[];
  value: string;
  onChange: (courseId: string) => void;
  className?: string;
}

/**
 * Which subject the screen shows. With a single subject it is just a label; with several it is a
 * native select, which keeps the platform picker on phones and full keyboard support.
 */
export function CoursePicker({ courses, value, onChange, className = "" }: CoursePickerProps) {
  const id = useId();
  const current = courses.find((c) => c.id === value);

  if (courses.length <= 1) {
    return (
      <p
        className={`inline-flex max-w-full items-center gap-2 rounded-2xl border border-line bg-card px-4 py-2.5 text-sm font-semibold shadow-card ${className}`}
      >
        <BookOpen className="size-4 shrink-0 text-primary" aria-hidden />
        <span className="sr-only">Materia: </span>
        <span className="truncate">{current?.name}</span>
      </p>
    );
  }

  return (
    <div className={`relative max-w-full ${className}`}>
      <label htmlFor={id} className="sr-only">
        Materia
      </label>
      <BookOpen className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-primary" aria-hidden />
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full min-w-0 cursor-pointer appearance-none truncate rounded-2xl border border-line bg-card py-2.5 pl-10 pr-10 text-sm font-semibold text-fg shadow-card outline-none transition-colors hover:border-primary/60 focus:border-primary sm:w-auto sm:max-w-xs"
      >
        {courses.map((course) => (
          <option key={course.id} value={course.id}>
            {course.name}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-4 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
    </div>
  );
}
