/**
 * The subject each user last chose, remembered per account on this device. Storage can be
 * unavailable (private mode, blocked site data): every access is guarded and falls back to "none".
 */

const PREFIX = "tm-course:";
const listeners = new Set<() => void>();

const keyFor = (userId: string) => `${PREFIX}${userId}`;

export function readSelectedCourse(userId: string): string | null {
  try {
    return window.localStorage.getItem(keyFor(userId));
  } catch {
    return null;
  }
}

export function writeSelectedCourse(userId: string, courseId: string): void {
  try {
    window.localStorage.setItem(keyFor(userId), courseId);
  } catch {
    /* storage unavailable: the choice lasts only for this render */
  }
  listeners.forEach((notify) => notify());
}

/** Notifies on changes from this tab and from other tabs. */
export function subscribeSelectedCourse(notify: () => void): () => void {
  listeners.add(notify);
  window.addEventListener("storage", notify);
  return () => {
    listeners.delete(notify);
    window.removeEventListener("storage", notify);
  };
}
