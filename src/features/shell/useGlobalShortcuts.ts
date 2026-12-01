import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { useQuickLog } from "@/features/time/QuickLogDialog";
import { useTimerActions } from "@/features/time/timerActions";
import { shouldIgnoreShortcut } from "@/lib/shortcuts";
import { usePalette } from "./CommandPalette";
import type { NAV_ITEMS } from "./nav";

/** `G` depois desta tecla vai para a tela. Ordem igual à de NAV_ITEMS. */
export const GO_KEYS: Record<string, (typeof NAV_ITEMS)[number]["to"]> = {
  s: "/",
  t: "/tarefas",
  h: "/horas",
  r: "/reunioes",
  e: "/equipe",
  p: "/pessoal",
};
const GO_WINDOW_MS = 1500;

/**
 * Atalhos globais (DESIGN.md › Interações globais). Ctrl/⌘ K abre a palette de qualquer lugar;
 * os de uma tecla ficam desligados em campos de texto e com dialog/menu aberto.
 */
export function useGlobalShortcuts() {
  const navigate = useNavigate();
  const quickLog = useQuickLog();
  const timer = useTimerActions();
  const goPending = useRef(0);
  // Refs para o listener não ser recriado a cada render.
  const actions = useRef({ quickLog, timer });
  actions.current = { quickLog, timer };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        const { open, setOpen } = usePalette.getState();
        setOpen(!open);
        return;
      }
      if (e.repeat || shouldIgnoreShortcut(e)) return;
      const key = e.key.toLowerCase();

      if (goPending.current && Date.now() - goPending.current < GO_WINDOW_MS) {
        goPending.current = 0;
        const to = GO_KEYS[key];
        if (to) {
          e.preventDefault();
          navigate({ to });
        }
        return;
      }

      // "?" chega como "/" + Shift em alguns teclados/emuladores.
      if (e.key === "?" || (e.shiftKey && (e.key === "/" || e.code === "Slash"))) {
        e.preventDefault();
        usePalette.getState().setHelp(true);
        return;
      }
      if (e.shiftKey) return;
      switch (key) {
        case "g":
          goPending.current = Date.now();
          return;
        case "l":
          e.preventDefault();
          actions.current.quickLog.open();
          return;
        case "t":
          e.preventDefault();
          void actions.current.timer.toggle();
          return;
        case "n":
          e.preventDefault();
          navigate({ to: "/tarefas", search: (prev) => ({ ...prev, nova: true }) });
          return;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate]);
}
