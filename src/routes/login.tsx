import { zodResolver } from "@hookform/resolvers/zod";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { setTokens } from "@/api/client";
import { login } from "@/api/endpoints/auth";
import { errorMessage, hasCode } from "@/api/errors";
import { Logo } from "@/components/common/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { loadIdentity, useSession } from "@/features/auth/session";

export const Route = createFileRoute("/login")({
  beforeLoad: () => {
    if (useSession.getState().status === "authenticated") throw redirect({ to: "/" });
  },
  component: LoginPage,
});

const schema = z.object({
  email: z.email("Informe um e-mail válido"),
  password: z.string().min(1, "Informe a senha"),
});
type FormValues = z.infer<typeof schema>;

const LOCKOUT_MS = 5 * 60 * 1000;

function useCountdown(until: number | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!until) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [until]);
  return until ? Math.max(0, until - now) : 0;
}

function LoginPage() {
  const navigate = useNavigate();
  const { queryClient } = Route.useRouteContext();
  const [formError, setFormError] = useState<string | null>(null);
  const [lockedUntil, setLockedUntil] = useState<number | null>(null);
  const remaining = useCountdown(lockedUntil);
  const locked = remaining > 0;

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = handleSubmit(async ({ email, password }) => {
    setFormError(null);
    try {
      setTokens(await login(email, password));
      await loadIdentity(queryClient);
      await navigate({ to: "/" });
    } catch (err) {
      if (hasCode(err, "members.locked_out")) setLockedUntil(Date.now() + LOCKOUT_MS);
      setFormError(errorMessage(err));
    }
  });

  const mm = Math.floor(remaining / 60000);
  const ss = String(Math.floor((remaining % 60000) / 1000)).padStart(2, "0");

  return (
    <main className="flex min-h-dvh items-center justify-center px-4">
      <div className="w-full max-w-sm space-y-8">
        <div className="flex flex-col items-center gap-3">
          <Logo size={48} />
          <h1 className="font-semibold text-page">DuoBoard</h1>
        </div>

        <form onSubmit={onSubmit} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="email">E-mail</Label>
            <Input
              id="email"
              type="email"
              autoComplete="username"
              autoFocus
              className="h-11 text-base"
              aria-invalid={!!errors.email}
              {...register("email")}
            />
            {errors.email && <p className="text-danger text-meta">{errors.email.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="password">Senha</Label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              className="h-11 text-base"
              aria-invalid={!!errors.password}
              {...register("password")}
            />
            {errors.password && <p className="text-danger text-meta">{errors.password.message}</p>}
          </div>

          {formError && (
            <p role="alert" className="rounded-lg bg-danger/10 px-3 py-2 text-danger">
              {locked ? (
                <>
                  Muitas tentativas. Tente de novo em{" "}
                  <span className="tabular">{`${mm}:${ss}`}</span>.
                </>
              ) : (
                formError
              )}
            </p>
          )}

          <Button type="submit" className="h-11 w-full" disabled={isSubmitting || locked}>
            {isSubmitting && <Loader2 className="animate-spin" aria-hidden />}
            Entrar
          </Button>
        </form>
      </div>
    </main>
  );
}
