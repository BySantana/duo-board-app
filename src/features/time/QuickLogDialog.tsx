import { createContext, type ReactNode, useCallback, useContext, useMemo, useState } from "react";
import type { Guid, TimeEntry } from "@/api/types";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useMediaQuery } from "@/lib/hooks";
import { QuickLog } from "./QuickLog";

interface OpenOptions {
  entry?: TimeEntry;
  taskId?: Guid | null;
}

interface QuickLogContextValue {
  open: (options?: OpenOptions) => void;
}

const QuickLogContext = createContext<QuickLogContextValue | null>(null);

export function useQuickLog(): QuickLogContextValue {
  const ctx = useContext(QuickLogContext);
  if (!ctx) throw new Error("useQuickLog fora do QuickLogProvider");
  return ctx;
}

/** Disponibiliza o QuickLog em qualquer tela (botão "+", atalho L, editar lançamento). */
export function QuickLogProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ open: boolean; options: OpenOptions; key: number }>({
    open: false,
    options: {},
    key: 0,
  });
  const desktop = useMediaQuery("(min-width: 768px)");

  const open = useCallback((options: OpenOptions = {}) => {
    setState((s) => ({ open: true, options, key: s.key + 1 }));
  }, []);
  const close = () => setState((s) => ({ ...s, open: false }));
  const onOpenChange = (value: boolean) => (value ? undefined : close());

  const value = useMemo(() => ({ open }), [open]);
  const editing = !!state.options.entry;
  const title = editing ? "Editar lançamento" : "Lançar horas";
  const description = editing
    ? "Só você pode alterar seus lançamentos."
    : "Duração, categoria e pronto.";

  const form = (
    <QuickLog
      key={state.key}
      entry={state.options.entry}
      defaultTaskId={state.options.taskId ?? null}
      onDone={close}
      autoFocus={desktop}
    />
  );

  return (
    <QuickLogContext.Provider value={value}>
      {children}
      {desktop ? (
        <Dialog open={state.open} onOpenChange={onOpenChange}>
          <DialogContent className="sm:max-w-xl">
            <DialogHeader>
              <DialogTitle>{title}</DialogTitle>
              <DialogDescription>{description}</DialogDescription>
            </DialogHeader>
            {form}
          </DialogContent>
        </Dialog>
      ) : (
        <Sheet open={state.open} onOpenChange={onOpenChange}>
          <SheetContent
            side="bottom"
            className="max-h-[92dvh] overflow-y-auto rounded-t-2xl px-4 pb-[calc(env(safe-area-inset-bottom)+16px)]"
          >
            <SheetHeader className="px-0">
              <SheetTitle>{title}</SheetTitle>
              <SheetDescription>{description}</SheetDescription>
            </SheetHeader>
            {form}
          </SheetContent>
        </Sheet>
      )}
    </QuickLogContext.Provider>
  );
}
