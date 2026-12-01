import { Link } from "@tanstack/react-router";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useState } from "react";
import { Logo } from "@/components/common/Logo";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { NAV_ITEMS } from "./nav";
import { UserMenu } from "./UserMenu";
import { useNavSignals } from "./useNavSignals";

const COLLAPSE_KEY = "duoboard.sidebar.collapsed";

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * Sidebar desktop: 232 px, recolhível para 64 px. Entre 768 e 1024 px fica sempre recolhida.
 */
export function Sidebar() {
  const [userCollapsed, setUserCollapsed] = useState(readCollapsed);
  const { unreadMeetings, tasksAlert } = useNavSignals();

  const toggle = () => {
    const next = !userCollapsed;
    setUserCollapsed(next);
    try {
      localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0");
    } catch {
      // ignora
    }
  };

  // Em telas médias a sidebar é sempre estreita; em ≥1024 obedece ao usuário.
  const wide = !userCollapsed;

  return (
    <aside
      className={cn(
        "group/sidebar sticky top-0 hidden h-dvh shrink-0 flex-col border-r bg-surface px-3 py-4 transition-[width] duration-[320ms] ease-standard md:flex",
        "w-16",
        wide && "lg:w-[232px]",
      )}
      data-wide={wide}
    >
      <div className="mb-6 flex items-center gap-2 px-1.5">
        <Logo size={26} />
        <span className={cn("hidden font-semibold text-section", wide && "lg:inline")}>
          DuoBoard
        </span>
      </div>

      <nav aria-label="Principal" className="flex flex-1 flex-col gap-1">
        {NAV_ITEMS.map((item) => {
          const badge = item.to === "/reunioes" && unreadMeetings > 0 ? unreadMeetings : null;
          const dot = item.to === "/tarefas" && tasksAlert;
          const link = (
            <Link
              to={item.to}
              activeOptions={{ exact: item.to === "/" }}
              className="relative flex h-10 items-center gap-3 rounded-lg px-2.5 text-text-muted transition-colors duration-[120ms] hover:bg-surface-2 hover:text-text data-[status=active]:bg-surface-2 data-[status=active]:text-text"
            >
              <item.icon className="size-5 shrink-0" aria-hidden />
              <span className={cn("hidden flex-1 font-medium", wide && "lg:inline")}>
                {item.label}
              </span>
              {badge !== null && (
                <span
                  className={cn(
                    "tabular flex h-5 min-w-5 items-center justify-center rounded-full bg-info px-1.5 text-[11px] text-bg",
                    "absolute top-1 right-1",
                    wide && "lg:static",
                  )}
                >
                  {badge}
                  <span className="sr-only"> não lidas</span>
                </span>
              )}
              {dot && (
                <span
                  className={cn(
                    "absolute top-2 right-2 size-2 rounded-full bg-danger",
                    wide && "lg:static",
                  )}
                  role="img"
                  aria-label="Tarefas vencidas"
                />
              )}
            </Link>
          );
          return (
            <Tooltip key={item.to}>
              <TooltipTrigger asChild>{link}</TooltipTrigger>
              <TooltipContent side="right" className={cn(wide && "lg:hidden")}>
                {item.label}
              </TooltipContent>
            </Tooltip>
          );
        })}
      </nav>

      <button
        type="button"
        onClick={toggle}
        aria-label={wide ? "Recolher menu" : "Expandir menu"}
        className="mb-2 hidden h-9 items-center justify-center rounded-lg text-text-muted hover:bg-surface-2 hover:text-text lg:flex"
      >
        {wide ? <PanelLeftClose className="size-4" /> : <PanelLeftOpen className="size-4" />}
      </button>

      <div className="hidden lg:block">
        <UserMenu collapsed={!wide} />
      </div>
      <div className="lg:hidden">
        <UserMenu collapsed />
      </div>
    </aside>
  );
}
