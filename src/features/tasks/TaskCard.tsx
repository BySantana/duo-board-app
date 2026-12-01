import { useDraggable } from "@dnd-kit/core";
import { Link } from "@tanstack/react-router";
import { Link2 } from "lucide-react";
import type { Task, WorkTaskStatus } from "@/api/types";
import { DateChip } from "@/components/common/DateChip";
import { MemberAvatar, roleColor } from "@/components/common/MemberAvatar";
import { useMember } from "@/features/auth/hooks";
import { cn } from "@/lib/utils";
import { PriorityIcon, StaleBadge, StatusPill } from "./parts";

/** Momento do último fim de drag: o clique que vem junto não deve abrir o detalhe. */
let lastDragEnd = 0;
export const markDragEnd = () => {
  lastDragEnd = Date.now();
};
const justDragged = () => Date.now() - lastDragEnd < 250;

interface TaskCardProps {
  task: Task;
  onStatus: (task: Task, to: WorkTaskStatus) => void;
  /** Versão flutuante (DragOverlay): inclinada, com sombra, sem interação. */
  overlay?: boolean;
  /** O card original enquanto a cópia é arrastada. */
  ghost?: boolean;
  isNew?: boolean;
}

export function TaskCardView({ task, onStatus, overlay, ghost, isNew }: TaskCardProps) {
  const owner = useMember(task.ownerId);

  return (
    <div
      className={cn(
        "relative flex flex-col gap-2 overflow-hidden rounded-lg border bg-surface py-3 pr-3 pl-4 transition-[transform,box-shadow,opacity] duration-150",
        "hover:-translate-y-px hover:shadow-md motion-reduce:hover:translate-y-0",
        overlay && "rotate-2 cursor-grabbing shadow-xl motion-reduce:rotate-0",
        ghost && "opacity-40",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "absolute inset-y-0 left-0 w-[3px]",
          owner ? roleColor[owner.role].solid : "bg-border",
        )}
      />
      <div className="flex items-start gap-2">
        <PriorityIcon priority={task.priority} className="mt-0.5" />
        <Link
          to="/tarefas/$id"
          params={{ id: task.id }}
          search={(prev) => prev}
          onClick={(e) => {
            if (justDragged()) e.preventDefault();
          }}
          tabIndex={overlay ? -1 : undefined}
          className="line-clamp-2 min-w-0 flex-1 break-words font-medium after:absolute after:inset-0 after:content-['']"
        >
          {task.title}
        </Link>
        {isNew && (
          <span
            className="mt-1.5 size-2 shrink-0 rounded-full bg-accent"
            title="Novo"
            aria-hidden
          />
        )}
      </div>
      <div className="relative z-10 flex flex-wrap items-center gap-1.5">
        {overlay ? null : <StatusPill task={task} size="sm" onPick={(to) => onStatus(task, to)} />}
        {task.dueDate && <DateChip date={task.dueDate} done={task.status === "Done"} />}
        <StaleBadge task={task} />
        {task.sourceMeetingId && (
          <Link2 className="size-4 text-text-muted" role="img" aria-label="Veio de reunião" />
        )}
        <span className="flex-1" />
        <MemberAvatar member={owner} size="sm" />
      </div>
    </div>
  );
}

/** Card arrastável do board. Drag com mouse, toque (segurar) e teclado (Espaço). */
export function DraggableTaskCard(props: Omit<TaskCardProps, "overlay" | "ghost">) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: props.task.id,
    data: { task: props.task },
    attributes: { roleDescription: "tarefa arrastável" },
  });

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className="touch-manipulation rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
    >
      <TaskCardView {...props} ghost={isDragging} />
    </div>
  );
}
