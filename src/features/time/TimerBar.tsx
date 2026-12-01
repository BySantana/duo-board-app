import { ChevronDown, Loader2, Play, Square, Trash2 } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import type { TimeCategory } from "@/api/types";
import { roleColor } from "@/components/common/MemberAvatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useMe } from "@/features/auth/hooks";
import { useTaskIndex } from "@/features/tasks/queries";
import { useNow } from "@/lib/hooks";
import { formatClock } from "@/lib/time";
import { cn } from "@/lib/utils";
import { CATEGORIES, CATEGORY, lastCategory } from "./categories";
import { useTimer } from "./queries";
import { useTimerActions } from "./timerActions";

type Variant = "compact" | "large" | "pill";

/** Elapsed em ms a partir do `startedAt` do servidor. */
export function useTimerElapsed() {
  const { data: timer } = useTimer();
  const now = useNow(!!timer);
  return { timer, elapsed: timer ? now - Date.parse(timer.startedAt) : 0 };
}

/**
 * Timer global. Parado: "Iniciar" + categoria. Rodando: ponto pulsando, tempo, Parar, Descartar.
 * `pill` só aparece com timer rodando (mobile, acima da bottom nav).
 */
export function TimerBar({
  variant = "compact",
  className,
}: {
  variant?: Variant;
  className?: string;
}) {
  const me = useMe();
  const reduced = useReducedMotion();
  const { timer, elapsed } = useTimerElapsed();
  const { isLoading } = useTimer();
  const tasks = useTaskIndex();
  const [category, setCategory] = useState<TimeCategory>(lastCategory);

  const actions = useTimerActions();

  const large = variant === "large";
  if (variant === "pill" && !timer) return null;
  if (isLoading) return null;

  const color = roleColor[me.role];
  const taskTitle = timer?.taskId ? tasks.get(timer.taskId)?.title : undefined;

  return (
    <div
      className={cn(
        "flex items-center gap-2",
        large && "flex-wrap gap-3 rounded-xl border bg-surface p-4 md:p-5",
        variant === "pill" &&
          "rounded-full border bg-surface/95 py-1.5 pr-1.5 pl-4 shadow-lg backdrop-blur",
        className,
      )}
    >
      {timer ? (
        <>
          <span className="relative flex size-2.5 shrink-0" aria-hidden>
            {!reduced && (
              <motion.span
                className={cn("absolute inset-0 rounded-full", color.solid)}
                animate={{ scale: [1, 2.2], opacity: [0.6, 0] }}
                transition={{ duration: 1.4, repeat: Infinity, ease: "easeOut" }}
              />
            )}
            <span className={cn("relative size-2.5 rounded-full", color.solid)} />
          </span>
          <span
            className={cn("tabular font-medium", large ? "text-hero leading-none" : "text-base")}
            role="timer"
            aria-label="Tempo do timer"
          >
            {formatClock(elapsed)}
          </span>
          <span
            className={cn(
              "min-w-0 truncate text-text-muted text-meta",
              variant === "compact" && "hidden lg:inline",
              large && "basis-full sm:basis-auto sm:flex-1 sm:text-sm",
              variant === "pill" && "flex-1",
            )}
          >
            {CATEGORY[timer.category].label}
            {taskTitle && ` · ${taskTitle}`}
          </span>
          <Button
            size={large ? "lg" : "sm"}
            onClick={actions.stop}
            disabled={actions.stopping}
            aria-label="Parar timer"
            className={cn(variant === "pill" && "rounded-full")}
          >
            {actions.stopping ? <Loader2 className="animate-spin" /> : <Square aria-hidden />}
            {variant !== "pill" && "Parar"}
          </Button>
          <Button
            size={large ? "icon-lg" : "icon-sm"}
            variant="ghost"
            onClick={actions.requestDiscard}
            aria-label="Descartar timer"
            className={cn(variant === "pill" && "rounded-full")}
          >
            <Trash2 aria-hidden />
          </Button>
        </>
      ) : (
        <>
          {large && (
            <span className="tabular flex-1 text-hero text-text-muted leading-none">00:00:00</span>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size={large ? "lg" : "sm"}
                aria-label={`Categoria do timer: ${CATEGORY[category].label}`}
              >
                {(() => {
                  const Icon = CATEGORY[category].icon;
                  return <Icon aria-hidden />;
                })()}
                <span className={cn(!large && "hidden xl:inline")}>{CATEGORY[category].short}</span>
                <ChevronDown className="opacity-60" aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuRadioGroup
                value={category}
                onValueChange={(v) => setCategory(v as TimeCategory)}
              >
                {CATEGORIES.map((c) => (
                  <DropdownMenuRadioItem key={c.value} value={c.value}>
                    <c.icon aria-hidden /> {c.label}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            size={large ? "lg" : "sm"}
            onClick={() => actions.start(category)}
            disabled={actions.starting}
          >
            {actions.starting ? <Loader2 className="animate-spin" /> : <Play aria-hidden />}
            Iniciar
          </Button>
        </>
      )}
    </div>
  );
}
