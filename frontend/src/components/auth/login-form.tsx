"use client";

import { motion } from "motion/react";
import { LoaderCircle, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import type { FormEvent } from "react";
import { useLogin } from "@/lib/api/hooks/use-auth";
import { spring, tap } from "@/lib/motion";
import { useAfterDelay, useServerWakeUp } from "@/lib/hooks/use-server-wakeup";
import { useApp } from "@/lib/providers/app-providers";
import { AuthScreen } from "./auth-screen";
import { Field, PasswordField, isValidEmail, safeNext } from "./form-field";

interface FieldErrors {
  email?: string;
  password?: string;
}

function validate(email: string, password: string): FieldErrors {
  const errors: FieldErrors = {};
  if (!isValidEmail(email)) errors.email = "Escribe un correo válido, por ejemplo nombre@universidad.edu";
  if (password.length < 8) errors.password = "La contraseña tiene al menos 8 caracteres.";
  return errors;
}

export function LoginForm() {
  const router = useRouter();
  const { authStatus, role, signIn } = useApp();
  const login = useLogin();
  useServerWakeUp();
  const waking = useAfterDelay(login.isPending, 4000);
  const ids = { email: useId(), password: useId() };

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitted, setSubmitted] = useState(false);

  // Already signed in (or just signed in): go into the app.
  useEffect(() => {
    if (authStatus === "authenticated") router.replace(safeNext(role));
  }, [authStatus, role, router]);

  const errors = submitted ? validate(email, password) : {};

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (Object.keys(validate(email, password)).length > 0 || login.isPending) return;
    login.mutate({ email: email.trim(), password }, { onSuccess: signIn });
  }

  return (
    <AuthScreen
      title="Entra a TutoMind"
      subtitle="Tu tutor y el seguimiento de tus materias, en un solo lugar."
      footer={
        <>
          ¿No tienes cuenta?{" "}
          <Link href="/registro" className="font-semibold text-ink-primary underline-offset-4 hover:underline">
            Crear una cuenta
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-5 rounded-3xl border border-line bg-card p-6 shadow-card">
        <Field
          id={ids.email}
          label="Correo"
          type="email"
          inputMode="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="nombre@universidad.edu"
          error={errors.email}
        />

        <PasswordField
          id={ids.password}
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
          error={errors.password}
        />

        {login.isError && (
          <p role="alert" className="flex items-start gap-2 text-sm text-ink-danger">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            {login.error.message}
          </p>
        )}

        <motion.button
          type="submit"
          disabled={login.isPending}
          whileTap={tap}
          transition={spring}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-primary px-4 py-3.5 text-base font-semibold text-on-primary disabled:opacity-70"
        >
          {login.isPending && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
          {login.isPending ? "Entrando…" : "Entrar"}
        </motion.button>

        {waking && (
          <p role="status" className="text-center text-sm text-muted">
            El servidor estaba dormido y está despertando. Puede tardar hasta un minuto.
          </p>
        )}
      </form>
    </AuthScreen>
  );
}
