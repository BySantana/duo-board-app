import { toast } from "sonner";
import { create } from "zustand";
import { errorMessage, hasCode } from "@/api/errors";
import type { TimeCategory } from "@/api/types";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useNow } from "@/lib/hooks";
import { formatClock, formatDuration } from "@/lib/time";
import { CATEGORY, lastCategory, rememberCategory } from "./categories";
import { useDeleteEntry, useDiscardTimer, useStartTimer, useStopTimer, useTimer } from "./queries";

/**
 * Estado de UI do timer compartilhado entre as TimerBars, o atalho T e a command palette.
 * Os diálogos (descartar, menos de 1 minuto) existem uma vez só, em `<TimerDialogs />`.
 */
const useTimerUi = create<{
  confirmDiscard: boolean;
  tooShort: boolean;
  announce: string;
  set: (patch: Partial<{ confirmDiscard: boolean; tooShort: boolean; announce: string }>) => void;
}>((set) => ({
  confirmDiscard: false,
  tooShort: false,
  announce: "",
  set: (patch) => set(patch),
}));

export function useTimerActions() {
  const { data: timer } = useTimer();
  const start = useStartTimer();
  const stop = useStopTimer();
  const discard = useDiscardTimer();
  const removeEntry = useDeleteEntry();
  const ui = useTimerUi((s) => s.set);

  const handleStart = async (category: TimeCategory = lastCategory()) => {
    try {
      await start.mutateAsync({ category });
      rememberCategory(category);
      ui({ announce: `Timer iniciado em ${CATEGORY[category].label}` });
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const handleStop = async () => {
    try {
      const entry = await stop.mutateAsync();
      ui({ announce: "Timer parado" });
      toast.success(
        `${formatDuration(entry.durationMinutes)} lançados em ${CATEGORY[entry.category].label}`,
        {
          action: {
            label: "Desfazer",
            onClick: () =>
              removeEntry.mutate(entry.id, {
                onSuccess: () => toast("Lançamento desfeito"),
                onError: (err) => toast.error(errorMessage(err)),
              }),
          },
        },
      );
    } catch (err) {
      if (hasCode(err, "timesheet.invalid_duration")) ui({ tooShort: true });
      else toast.error(errorMessage(err));
    }
  };

  const handleDiscard = async () => {
    ui({ confirmDiscard: false, tooShort: false });
    try {
      await discard.mutateAsync();
      ui({ announce: "Timer descartado" });
      toast("Timer descartado");
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return {
    timer,
    starting: start.isPending,
    stopping: stop.isPending,
    start: handleStart,
    stop: handleStop,
    discard: handleDiscard,
    requestDiscard: () => ui({ confirmDiscard: true }),
    /** Atalho T e palette: inicia na última categoria ou para o que está rodando. */
    toggle: () => {
      if (start.isPending || stop.isPending) return;
      return timer ? handleStop() : handleStart();
    },
  };
}

/** Diálogos e anúncio do timer. Montado uma vez no layout autenticado. */
export function TimerDialogs() {
  const { confirmDiscard, tooShort, announce, set } = useTimerUi();
  const { timer, discard } = useTimerActions();
  const now = useNow(confirmDiscard && !!timer);
  const elapsed = timer ? now - Date.parse(timer.startedAt) : 0;

  return (
    <>
      <span className="sr-only" aria-live="polite">
        {announce}
      </span>

      <AlertDialog open={confirmDiscard} onOpenChange={(v) => set({ confirmDiscard: v })}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Descartar o timer?</AlertDialogTitle>
            <AlertDialogDescription>
              {formatClock(elapsed)} não serão lançados. Não dá para desfazer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuar contando</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={discard}>
              Descartar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={tooShort} onOpenChange={(v) => set({ tooShort: v })}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Menos de 1 minuto</AlertDialogTitle>
            <AlertDialogDescription>Continuar ou descartar?</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuar</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={discard}>
              Descartar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
