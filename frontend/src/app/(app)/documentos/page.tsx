import { redirect } from "next/navigation";

/** Documents now live inside each subject. */
export default function DocumentsPage() {
  redirect("/materias");
}
