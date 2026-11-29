"use client";

import { AnimatePresence, motion } from "motion/react";
import { ChevronDown, LoaderCircle, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import type { FormEvent } from "react";
import { ApiError } from "@/lib/api/errors";
import { useRegister } from "@/lib/api/hooks/use-auth";
import { spring, tap } from "@/lib/motion";
import { useAfterDelay, useServerWakeUp } from "@/lib/hooks/use-server-wakeup";
import { useApp } from "@/lib/providers/app-providers";
import { AuthScreen } from "./auth-screen";
import { Field, PasswordField, isValidEmail, safeNext } from "./form-field";

interface FieldErrors {
  name?: string;
  email?: string;
  password?: string;
  inviteCode?: string;
}

function validate(name: string, email: string, password: string): FieldErrors {
  const errors: FieldErrors = {};
  if (!name.trim()) errors.name = "Escribe tu nombre como quieres que lo vea tu docente.";
  if (!isValidEmail(email)) errors.email = "Escribe un correo válido, por ejemplo nombre@universidad.edu";
  if (password.length < 8) errors.password = "Usa al menos 8 caracteres.";
  return errors;
}

/** Server errors that belong to one field are shown next to it. */
function serverErrors(error: Error | null): { fields: FieldErrors; general: string | null } {
  if (!error) return { fields: {}, general: null };
  if (error instanceof ApiError && error.code === "email_taken") {
    return { fields: { email: "Ya existe una cuenta con ese correo. Entra con tu contraseña o usa otro correo." }, general: null };
  }
  if (error instanceof ApiError && error.code === "invalid_invite_code") {
    return {
      fields: { inviteCode: "El código de docente no es válido. Revísalo, o déjalo vacío para crear una cuenta de estudiante." },
      general: null,
    };
  }
  return { fields: {}, general: error.message };
}

export function RegisterForm() {
  const router = useRouter();
  const { authStatus, role, signIn } = useApp();
  const register = useRegister();
  useServerWakeUp();
  const waking = useAfterDelay(register.isPending, 4000);
  const ids = { name: useId(), email: useId(), password: useId(), code: useId(), panel: useId() };

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [teacherOpen, setTeacherOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (authStatus === "authenticated") router.replace(safeNext(role));
  }, [authStatus, role, router]);

  // Editing the form clears the previous server answer.
  const clearServerError = () => {
    if (register.isError) register.reset();
  };

  const local = submitted ? validate(name, email, password) : {};
  const server = serverErrors(register.error);
  const errors: FieldErrors = { ...server.fields, ...local };

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (Object.keys(validate(name, email, password)).length > 0 || register.isPending) return;
    const code = teacherOpen ? inviteCode.trim() : "";
    register.mutate(
      { name: name.trim(), email: email.trim(), password, teacher_invite_code: code || null },
      { onSuccess: signIn },
    );
  }

  return (
    <AuthScreen
      title="Crea tu cuenta"
      subtitle="Únete a tus materias con el código que te comparte tu docente."
      footer={
        <>
          ¿Ya tienes cuenta?{" "}
          <Link href="/login" className="font-semibold text-ink-primary underline-offset-4 hover:underline">
            Entrar
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-5 rounded-3xl border border-line bg-card p-6 shadow-card">
        <Field
          id={ids.name}
          label="Nombre"
          autoComplete="name"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            clearServerError();
          }}
          placeholder="Nombre y apellido"
          maxLength={200}
          error={errors.name}
        />

        <Field
          id={ids.email}
          label="Correo"
          type="email"
          inputMode="email"
          autoComplete="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            clearServerError();
          }}
          placeholder="nombre@universidad.edu"
          error={errors.email}
        />

        <PasswordField
          id={ids.password}
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          error={errors.password}
        />

        <div className="rounded-2xl border border-line">
          <motion.button
            type="button"
            whileTap={tap}
            transition={spring}
            aria-expanded={teacherOpen}
            aria-controls={ids.panel}
            onClick={() => setTeacherOpen((open) => !open)}
            className="flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left text-sm font-semibold"
          >
            ¿Eres docente?
            <motion.span animate={{ rotate: teacherOpen ? 180 : 0 }} transition={spring} className="grid text-muted">
              <ChevronDown className="size-4" aria-hidden />
            </motion.span>
          </motion.button>
          <AnimatePresence initial={false}>
            {teacherOpen && (
              <motion.div
                id={ids.panel}
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ ...spring, opacity: { duration: 0.15 } }}
                className="overflow-hidden"
              >
                <div className="px-4 pb-4">
                  <Field
                    id={ids.code}
                    label="Código de docente"
                    autoComplete="off"
                    value={inviteCode}
                    onChange={(e) => {
                      setInviteCode(e.target.value);
                      clearServerError();
                    }}
                    maxLength={200}
                    hint="Te lo entrega la institución en privado. Si eres estudiante, déjalo vacío."
                    error={errors.inviteCode}
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {server.general && (
          <p role="alert" className="flex items-start gap-2 text-sm text-ink-danger">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            {server.general}
          </p>
        )}

        <motion.button
          type="submit"
          disabled={register.isPending}
          whileTap={tap}
          transition={spring}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-primary px-4 py-3.5 text-base font-semibold text-on-primary disabled:opacity-70"
        >
          {register.isPending && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
          {register.isPending ? "Creando tu cuenta…" : "Crear cuenta"}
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
