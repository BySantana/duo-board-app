import type { QueryClient } from "@tanstack/react-query";
import { type ReactNode, useEffect, useState } from "react";
import { checkReady } from "@/api/endpoints/health";
import { Logo } from "@/components/common/Logo";
import { Button } from "@/components/ui/button";
import { boot } from "./session";

const WAKE_AFTER_MS = 2_000;
const GIVE_UP_AFTER_MS = 30_000;
const POLL_EVERY_MS = 2_000;

type Phase = "loading" | "waking" | "failed" | "ready";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Segura o app até o boot terminar. Se passar de 2 s, mostra "Acordando o servidor…"
 * (Azure em escala zero) e faz poll em /health/ready por até 30 s.
 */
export function BootGate({
  queryClient,
  children,
}: {
  queryClient: QueryClient;
  children: ReactNode;
}) {
  const [phase, setPhase] = useState<Phase>("loading");
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` reinicia o boot de propósito
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const startedAt = Date.now();
    const elapsed = () => Date.now() - startedAt;
    const update = (next: Phase) => {
      if (!cancelled) setPhase((current) => (current === "ready" ? current : next));
    };

    const wakeTimer = setTimeout(() => update("waking"), WAKE_AFTER_MS);
    const giveUpTimer = setTimeout(() => update("failed"), GIVE_UP_AFTER_MS);

    async function run() {
      while (!cancelled) {
        try {
          await boot(queryClient);
          if (!cancelled) setPhase("ready");
          return;
        } catch {
          // servidor não respondeu: espera ficar pronto e tenta de novo
          update("waking");
          while (!cancelled && elapsed() < GIVE_UP_AFTER_MS) {
            if (await checkReady(controller.signal)) break;
            await sleep(POLL_EVERY_MS);
          }
          if (elapsed() >= GIVE_UP_AFTER_MS) {
            update("failed");
            return;
          }
        }
      }
    }

    run();
    return () => {
      cancelled = true;
      controller.abort();
      clearTimeout(wakeTimer);
      clearTimeout(giveUpTimer);
    };
  }, [attempt, queryClient]);

  if (phase === "ready") return <>{children}</>;

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 px-4 text-center">
      <Logo size={56} breathing={phase !== "failed"} />
      <div aria-live="polite" className="min-h-16 space-y-3">
        {phase === "waking" && (
          <p className="text-text-muted">Acordando o servidor… pode levar alguns segundos.</p>
        )}
        {phase === "failed" && (
          <>
            <p className="font-medium">Servidor não respondeu</p>
            <Button
              onClick={() => {
                setPhase("loading");
                setAttempt((n) => n + 1);
              }}
            >
              Tentar de novo
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
