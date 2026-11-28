import type { components } from "@/lib/api/schema";
import { listDocuments } from "./documents-store";
import { MOCK_COURSE_ID, MOCK_STUDENT_COURSES, MOCK_TEACHER_COURSES } from "./fixtures";

type Course = components["schemas"]["Course"];
type Enrollment = components["schemas"]["Enrollment"];
type EnrollmentStatus = components["schemas"]["EnrollmentStatus"];

/** In-memory state of the local mocks; it resets when the page reloads. */
const teacherCourses: Course[] = MOCK_TEACHER_COURSES.map((c) => ({ ...c }));
const studentCourses: Course[] = MOCK_STUDENT_COURSES.map((c) => ({ ...c }));

const requestedAt = (hoursAgo: number) => new Date(Date.now() - hoursAgo * 3_600_000).toISOString();

const enrollments: Enrollment[] = [
  { course_id: MOCK_COURSE_ID, student_id: "s9", name: "Sofía Medina", email: "sofia@correo.edu", status: "pending", requested_at: requestedAt(2) },
  { course_id: MOCK_COURSE_ID, student_id: "s10", name: "Tomás Rincón", email: "tomas@correo.edu", status: "pending", requested_at: requestedAt(20) },
  { course_id: MOCK_COURSE_ID, student_id: "s1", name: "Camila Torres", email: "camila@correo.edu", status: "approved", requested_at: requestedAt(900), decided_at: requestedAt(880) },
  { course_id: MOCK_COURSE_ID, student_id: "s2", name: "Andrés Rojas", email: "andres@correo.edu", status: "approved", requested_at: requestedAt(900), decided_at: requestedAt(880) },
];

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const newCode = () => Array.from({ length: 8 }, () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]).join("");

function withCounts(course: Course): Course {
  const rows = enrollments.filter((e) => e.course_id === course.id);
  return {
    ...course,
    student_count: rows.filter((e) => e.status === "approved").length,
    pending_count: rows.filter((e) => e.status === "pending").length,
    document_count: listDocuments(course.id).length,
  };
}

export const listTeacherCourses = (): Course[] => teacherCourses.map(withCounts);
export const listStudentCourses = (): Course[] => studentCourses;

export function createCourse(name: string): Course {
  const course: Course = {
    id: `c-${Date.now()}`,
    name,
    teacher_name: "Laura Gómez",
    created_at: new Date().toISOString(),
    join_code: newCode(),
    student_count: 0,
    pending_count: 0,
    document_count: 0,
  };
  teacherCourses.push(course);
  return course;
}

export function updateCourse(courseId: string, changes: { name?: string; newCode?: boolean }): Course | null {
  const course = teacherCourses.find((c) => c.id === courseId);
  if (!course) return null;
  if (changes.name) course.name = changes.name;
  if (changes.newCode) course.join_code = newCode();
  return withCounts(course);
}

/** Codes match like the server does: ignoring case, spaces and dashes. */
export function requestEnrollment(rawCode: string): Course | "not_found" | "conflict" {
  const code = rawCode.replace(/[\s-]/g, "").toUpperCase();
  const owned = teacherCourses.find((c) => c.join_code === code);
  if (!owned) return "not_found";
  const existing = studentCourses.find((c) => c.id === owned.id);
  if (existing && existing.enrollment_status !== "rejected") return "conflict";
  const view: Course = {
    id: owned.id,
    name: owned.name,
    teacher_name: owned.teacher_name,
    created_at: owned.created_at,
    enrollment_status: "pending",
  };
  if (existing) Object.assign(existing, view);
  else studentCourses.push(view);
  return view;
}

export function listEnrollments(courseId: string): Enrollment[] {
  const order: Record<EnrollmentStatus, number> = { pending: 0, approved: 1, rejected: 2 };
  return enrollments.filter((e) => e.course_id === courseId).sort((a, b) => order[a.status] - order[b.status]);
}

export function decideEnrollment(courseId: string, studentId: string, status: "approved" | "rejected"): Enrollment | null {
  const row = enrollments.find((e) => e.course_id === courseId && e.student_id === studentId);
  if (!row) return null;
  row.status = status;
  row.decided_at = new Date().toISOString();
  return row;
}

/** The tutor only answers in subjects the student was approved in. */
export function studentAccess(courseId: string): EnrollmentStatus | null {
  return studentCourses.find((c) => c.id === courseId)?.enrollment_status ?? null;
}
