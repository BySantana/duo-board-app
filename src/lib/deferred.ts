import { useSyncExternalStore } from "react";
import { toast } from "sonner";

export const UNDO_MS = 5_000;

/**
 * Exclusões com "Desfazer": o item some na hora e a chamada real só acontece depois de 5 s.
 * O estado fica fora do React para sobreviver a trocas de tela.
 */
export function createDeferredStore() {
  const pending = new Map<string, ReturnType<typeof setTimeout>>();
  const listeners = new Set<() => void>();
  let snapshot: ReadonlySet<string> = new Set();

  const emit = () => {
    snapshot = new Set(pending.keys());
    for (const l of listeners) l();
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };

  return {
    /** IDs escondidos porque a exclusão ainda pode ser desfeita. */
    usePending: (): ReadonlySet<string> => useSyncExternalStore(subscribe, () => snapshot),
    schedule(id: string, message: string, run: () => Promise<void>) {
      if (pending.has(id)) return;
      pending.set(
        id,
        setTimeout(async () => {
          pending.delete(id);
          try {
            await run();
          } finally {
            emit();
          }
        }, UNDO_MS),
      );
      emit();
      toast(message, {
        duration: UNDO_MS,
        action: {
          label: "Desfazer",
          onClick: () => {
            clearTimeout(pending.get(id));
            pending.delete(id);
            emit();
          },
        },
      });
    },
  };
}
