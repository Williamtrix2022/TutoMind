"use client";

import { AnimatePresence, motion } from "motion/react";
import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { spring, tap } from "@/lib/motion";

interface CopyButtonProps {
  value: string;
  /** Accessible name, e.g. "Copiar código". */
  label: string;
  className?: string;
}

/** Copies `value` to the clipboard and confirms it in place for a moment. */
export function CopyButton({ value, label, className = "" }: CopyButtonProps) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (state === "idle") return;
    const id = window.setTimeout(() => setState("idle"), 2000);
    return () => window.clearTimeout(id);
  }, [state]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setState("copied");
    } catch {
      setState("failed");
    }
  }

  return (
    <>
      <motion.button
        type="button"
        onClick={() => void copy()}
        whileTap={tap}
        transition={spring}
        aria-label={label}
        title={label}
        className={`relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-xl border border-line bg-canvas text-muted transition-colors hover:text-fg ${className}`}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={state === "copied" ? "check" : "copy"}
            initial={{ scale: 0.4, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.4, opacity: 0 }}
            transition={spring}
            className="grid"
          >
            {state === "copied" ? (
              <Check className="size-4 text-ink-success" aria-hidden />
            ) : (
              <Copy className="size-4" aria-hidden />
            )}
          </motion.span>
        </AnimatePresence>
      </motion.button>
      <span className="sr-only" role="status" aria-live="polite">
        {state === "copied" ? "Copiado." : state === "failed" ? "No se pudo copiar; selecciónalo y cópialo a mano." : ""}
      </span>
    </>
  );
}
