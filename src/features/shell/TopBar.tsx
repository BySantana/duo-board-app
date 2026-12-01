import { useRouterState } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { useEffect } from "react";
import { TimerBar, useTimerElapsed } from "@/features/time/TimerBar";
import { formatClock } from "@/lib/time";
import { usePalette } from "./CommandPalette";
import { titleFor } from "./nav";
import { useNavSignals } from "./useNavSignals";

/** `● 00:42 · DuoBoard` com timer; `(2) DuoBoard` com reuniões não lidas. */
function DocumentTitle() {
  const { unreadMeetings } = useNavSignals();
  const { timer, elapsed } = useTimerElapsed();
  const clock = timer ? formatClock(elapsed).slice(0, 5) : null;

  useEffect(() => {
    const unread = unreadMeetings > 0 ? `(${unreadMeetings}) ` : "";
    document.title = clock ? `● ${clock} · ${unread}DuoBoard` : `${unread}DuoBoard`;
  }, [clock, unreadMeetings]);

  return null;
}

/** Título da página, busca (Ctrl K) e TimerBar (desktop). */
export function TopBar() {
  const openPalette = usePalette((s) => s.setOpen);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const onHoras = pathname === "/horas";

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-bg/90 px-4 backdrop-blur md:px-6">
      <DocumentTitle />
      <h1 className="flex-1 truncate font-semibold text-section">{titleFor(pathname)}</h1>
      <button
        type="button"
        onClick={() => openPalette(true)}
        aria-label="Buscar"
        className="grid size-10 place-items-center rounded-lg text-text-muted hover:bg-surface-2 hover:text-text lg:hidden"
      >
        <Search className="size-5" aria-hidden />
      </button>
      <button
        type="button"
        onClick={() => openPalette(true)}
        aria-keyshortcuts="Control+K"
        className="hidden h-9 items-center gap-2 rounded-lg border bg-surface px-3 text-meta text-text-muted transition-colors duration-[120ms] hover:border-text-muted hover:text-text lg:flex"
      >
        <Search className="size-4" aria-hidden />
        Buscar
        <kbd className="tabular rounded bg-surface-2 px-1.5">Ctrl K</kbd>
      </button>
      {!onHoras && <TimerBar variant="compact" className="hidden md:flex" />}
    </header>
  );
}
