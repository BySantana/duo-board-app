import { ArrowDown, ArrowUp, ChevronDown, ChevronsUp, Hourglass } from "lucide-react";
import type { Task, TaskPriority, WorkTaskStatus } from "@/api/types";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { PRIORITY_LABEL, STATUS_LABEL, validTargets } from "./transitions";

export const STATUS_TONE: Record<WorkTaskStatus, string> = {
  Todo: "bg-surface-2 text-text-muted",
  InProgress: "bg-accent/15 text-accent",
  InReview: "bg-info/15 text-info",
  Done: "bg-success/15 text-success",
  Blocked: "bg-danger/15 text-danger",
};

export const STATUS_DOT: Record<WorkTaskStatus, string> = {
  Todo: "bg-text-muted",
  InProgress: "bg-accent",
  InReview: "bg-info",
  Done: "bg-success",
  Blocked: "bg-danger",
};

/** Dias sem atualização de uma tarefa não concluída (parada = mais de 3). */
export function staleDays(task: Pick<Task, "status" | "updatedAt">, now = Date.now()): number {
  if (task.status === "Done") return 0;
  return Math.floor((now - Date.parse(task.updatedAt)) / 86_400_000);
}
export const isStale = (task: Pick<Task, "status" | "updatedAt">) => staleDays(task) > 3;

/** Urgent ⇈ vermelho, High ↑, Normal sem ícone, Low ↓ apagado. */
export function PriorityIcon({
  priority,
  className,
}: {
  priority: TaskPriority;
  className?: string;
}) {
  const label = `Prioridade ${PRIORITY_LABEL[priority].toLowerCase()}`;
  const common = cn("size-4 shrink-0", className);
  switch (priority) {
    case "Urgent":
      return <ChevronsUp className={cn(common, "text-danger")} aria-label={label} role="img" />;
    case "High":
      return <ArrowUp className={cn(common, "text-warning")} aria-label={label} role="img" />;
    case "Low":
      return (
        <ArrowDown className={cn(common, "text-text-muted/70")} aria-label={label} role="img" />
      );
    default:
      return null;
  }
}

export function StaleBadge({ task }: { task: Pick<Task, "status" | "updatedAt"> }) {
  const days = staleDays(task);
  if (days <= 3) return null;
  return (
    <span className="inline-flex h-6 items-center gap-1 rounded-full bg-warning/15 px-2 text-meta text-warning">
      <Hourglass className="size-3" aria-hidden />
      parada há {days}d
    </span>
  );
}

/** Texto do botão de saída do bloqueio: "Desbloquear → Em revisão". */
export function unblockLabel(task: Pick<Task, "statusBeforeBlocked">): string {
  return task.statusBeforeBlocked
    ? `Desbloquear → ${STATUS_LABEL[task.statusBeforeBlocked]}`
    : "Desbloquear";
}

interface StatusPillProps {
  task: Task;
  onPick: (to: WorkTaskStatus) => void;
  size?: "sm" | "md";
  disabled?: boolean;
}

/** Pill de status; clicar abre menu só com as transições válidas. */
export function StatusPill({ task, onPick, size = "md", disabled }: StatusPillProps) {
  const targets = validTargets(task.status, task.statusBeforeBlocked);
  const pill = (
    <DropdownMenuTrigger
      disabled={disabled || targets.length === 0}
      aria-label={`Status: ${STATUS_LABEL[task.status]}. Mudar status de ${task.title}`}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full font-medium transition-colors hover:brightness-110 disabled:opacity-60",
        size === "sm" ? "h-6 px-2 text-meta" : "h-8 px-3",
        STATUS_TONE[task.status],
      )}
    >
      {STATUS_LABEL[task.status]}
      <ChevronDown className="size-3.5" aria-hidden />
    </DropdownMenuTrigger>
  );

  return (
    <DropdownMenu>
      {task.status === "Blocked" && task.blockedReason ? (
        <Tooltip>
          <TooltipTrigger asChild>{pill}</TooltipTrigger>
          <TooltipContent>Motivo: {task.blockedReason}</TooltipContent>
        </Tooltip>
      ) : (
        pill
      )}
      <DropdownMenuContent align="start">
        <DropdownMenuLabel className="text-meta text-text-muted">Mover para</DropdownMenuLabel>
        {targets.map((to) => (
          <DropdownMenuItem
            key={to}
            onSelect={() => onPick(to)}
            className={cn(to === "Blocked" && "text-danger focus:text-danger")}
          >
            <span className={cn("size-2 rounded-full", STATUS_DOT[to])} aria-hidden />
            {task.status === "Blocked" ? unblockLabel(task) : STATUS_LABEL[to]}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
