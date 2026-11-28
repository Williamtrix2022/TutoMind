import { CourseDetailView } from "@/components/courses/course-detail-view";

export const metadata = { title: "Materia" };

export default async function CoursePage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  return <CourseDetailView courseId={decodeURIComponent(courseId)} />;
}
