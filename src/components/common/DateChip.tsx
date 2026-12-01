import { CalendarClock } from "lucide-react";
import type { DateOnly } from "@/api/types";
import { daysBetween, relativeDay, today } from "@/lib/time";
import { cn } from "@/lib/utils";

interface DateChipProps {
  date: DateOnly;
  /** Força o estado de vencida (ex.: `overdue` do /me/week). Sem isso, calcula com `today()`. */
  overdue?: boolean;
  /** Prazo de algo já concluído não fica vermelho. */
  done?: boolean;
  className?: string;
}

/** "hoje", "amanhã", "sex", "12 dez". Vermelho se vencida, amarelo se hoje. */
export function DateChip({ date, overdue, done, className }: DateChipProps) {
  const diff = daysBetween(today(), date);
  const isOverdue = !done && (overdue ?? diff < 0);
  const isToday = !done && !isOverdue && diff === 0;
  const label = relativeDay(date);

  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 text-meta",
        isOverdue
          ? "bg-danger/15 text-danger"
          : isToday
            ? "bg-warning/15 text-warning"
            : "bg-surface-2 text-text-muted",
        className,
      )}
    >
      <CalendarClock className="size-3" aria-hidden />
      <span>
        {isOverdue && <span className="sr-only">Vencida: </span>}
        {label}
      </span>
    </span>
  );
}
