"use client";

import { AnimatePresence, motion } from "motion/react";
import { LoaderCircle } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { spring, tap } from "@/lib/motion";

interface ConfirmButtonProps {
  /** Visible label of the first button. */
  label: string;
  /** What the confirmation asks, in plain words. */
  question: string;
  /** Label of the button that actually runs the action. */
  confirmLabel: string;
  onConfirm: () => void;
  pending?: boolean;
  icon?: LucideIcon;
  /** Show only the icon in the idle state (the label stays as its accessible name). */
  iconOnly?: boolean;
  tone?: "danger" | "neutral";
}

/**
 * Two-step button for actions that cannot be undone. The first press only asks; the second
 * one runs the action. Escape or "Cancelar" goes back without doing anything.
 */
export function ConfirmButton({
  label,
  question,
  confirmLabel,
  onConfirm,
  pending = false,
  icon: Icon,
  iconOnly = false,
  tone = "danger",
}: ConfirmButtonProps) {
  const [armed, setArmed] = useState(false);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!armed) return;
    cancelRef.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setArmed(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [armed]);

  const confirmClass = tone === "danger" ? "bg-danger/20 text-ink-danger" : "bg-primary text-on-primary";

  return (
    <AnimatePresence initial={false} mode="popLayout">
      {armed || pending ? (
        <motion.div
          key="ask"
          role="group"
          aria-label={question}
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.96 }}
          transition={spring}
          className="flex flex-wrap items-center justify-end gap-2"
        >
          <span className="text-sm text-muted">{question}</span>
          <motion.button
            ref={cancelRef}
            type="button"
            whileTap={tap}
            transition={spring}
            disabled={pending}
            onClick={() => setArmed(false)}
            className="rounded-xl border border-line px-3 py-2 text-sm font-semibold text-muted hover:text-fg disabled:opacity-50"
          >
            Cancelar
          </motion.button>
          <motion.button
            type="button"
            whileTap={tap}
            transition={spring}
            disabled={pending}
            onClick={() => {
              onConfirm();
              setArmed(false);
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold disabled:opacity-70 ${confirmClass}`}
          >
            {pending && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
            {confirmLabel}
          </motion.button>
        </motion.div>
      ) : (
        <motion.button
          key="idle"
          type="button"
          whileTap={tap}
          transition={spring}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setArmed(true)}
          aria-label={iconOnly ? label : undefined}
          title={iconOnly ? label : undefined}
          className={
            iconOnly
              ? "grid size-10 shrink-0 place-items-center rounded-xl text-muted transition-colors hover:bg-canvas hover:text-fg"
              : "inline-flex items-center gap-1.5 rounded-xl border border-line px-3 py-2 text-sm font-semibold text-muted transition-colors hover:text-fg"
          }
        >
          {Icon && <Icon className="size-4" aria-hidden />}
          {!iconOnly && label}
        </motion.button>
      )}
    </AnimatePresence>
  );
}
