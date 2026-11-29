"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";
import { LogoMark } from "@/components/brand/logo-mark";

interface AuthScreenProps {
  title: string;
  subtitle: string;
  /** The form card. */
  children: ReactNode;
  /** Link to the other auth screen, under the card. */
  footer: ReactNode;
}

/** Shared frame of the login and registration screens. */
export function AuthScreen({ title, subtitle, children, footer }: AuthScreenProps) {
  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.3 }}
        className="w-full max-w-md space-y-8"
      >
        <div className="flex flex-col items-center gap-5 text-center">
          <LogoMark size={72} />
          <div className="space-y-1">
            <h1 className="text-3xl">{title}</h1>
            <p className="text-sm text-muted">{subtitle}</p>
          </div>
        </div>
        {children}
        <p className="text-center text-sm text-muted">{footer}</p>
      </motion.div>
    </main>
  );
}
