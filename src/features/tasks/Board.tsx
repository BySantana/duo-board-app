import {
  type Announcements,
  DndContext,
  type DragEndEvent,
  type DragOverEvent,
  DragOverlay,
  type DragStartEvent,
  defaultDropAnimationSideEffects,
  type KeyboardCoordinateGetter,
  KeyboardSensor,
  MeasuringStrategy,
  PointerSensor,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { Plus } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import type { Task, WorkTaskStatus } from "@/api/types";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { STATUS_DOT, unblockLabel } from "./parts";
import { DraggableTaskCard, markDragEnd, TaskCardView } from "./TaskCard";
import { canTransition, STATUS_LABEL } from "./transitions";

const COLUMNS: { status: WorkTaskStatus; label: string }[] = [
  { status: "Todo", label: "A fazer" },
  { status: "InProgress", label: "Em andamento" },
  { status: "InReview", label: "Em revisão" },
  { status: "Done", label: "Concluídas" },
];
const DONE_WINDOW_MS = 7 * 86_400_000;

/**
 * Setas pulam de coluna em coluna (ordem de leitura: faixa Bloqueadas, depois da esquerda para
 * a direita), em vez de mover o card alguns pixels.
 */
const columnCoordinates: KeyboardCoordinateGetter = (event, { context }) => {
  const { collisionRect, droppableRects, over } = context;
  if (!collisionRect) return undefined;
  const forward = event.code === "ArrowRight" || event.code === "ArrowDown";
  const backward = event.code === "ArrowLeft" || event.code === "ArrowUp";
  if (!forward && !backward) return undefined;
  event.preventDefault();

  const ordered = [...droppableRects.entries()].sort(([, a], [, b]) =>
    Math.abs(a.top - b.top) > 40 ? a.top - b.top : a.left - b.left,
  );
  const index = ordered.findIndex(([id]) => id === over?.id);
  const next = ordered[Math.min(ordered.length - 1, Math.max(0, index + (forward ? 1 : -1)))];
  if (!next) return undefined;
  const [, rect] = next;
  return {
    x: rect.left + Math.max(0, (rect.width - collisionRect.width) / 2),
    y: rect.top + 40,
  };
};

interface BoardProps {
  tasks: Task[];
  onStatus: (task: Task, to: WorkTaskStatus) => boolean;
  /** Formulário de nova tarefa no topo da coluna A fazer. */
  newTaskSlot?: ReactNode;
  onNewTask: () => void;
  newIds?: Set<string>;
}

export function Board({ tasks, onStatus, newTaskSlot, onNewTask, newIds }: BoardProps) {
  const [active, setActive] = useState<Task | null>(null);
  const [overId, setOverId] = useState<WorkTaskStatus | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 6 } }),
    useSensor(KeyboardSensor, {
      // Enter fica livre para abrir o detalhe; Espaço pega/solta.
      keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space", "Enter"] },
      coordinateGetter: columnCoordinates,
    }),
  );

  const byStatus = useMemo(() => {
    const now = Date.now();
    const groups: Record<WorkTaskStatus, Task[]> = {
      Todo: [],
      InProgress: [],
      InReview: [],
      Done: [],
      Blocked: [],
    };
    for (const t of tasks) {
      if (
        t.status === "Done" &&
        (!t.completedAt || now - Date.parse(t.completedAt) > DONE_WINDOW_MS)
      )
        continue;
      groups[t.status].push(t);
    }
    return groups;
  }, [tasks]);

  const isValid = (to: WorkTaskStatus) =>
    !!active && canTransition(active.status, to, active.statusBeforeBlocked);
  const showBlockedLane = byStatus.Blocked.length > 0 || (!!active && isValid("Blocked"));

  const handleStart = ({ active: a }: DragStartEvent) => {
    setActive((a.data.current?.task as Task | undefined) ?? null);
  };
  const handleOver = ({ over }: DragOverEvent) => {
    setOverId((over?.id as WorkTaskStatus | undefined) ?? null);
  };
  const handleEnd = ({ active: a, over }: DragEndEvent) => {
    markDragEnd();
    const task = a.data.current?.task as Task | undefined;
    const to = over?.id as WorkTaskStatus | undefined;
    setActive(null);
    setOverId(null);
    // Coluna inválida: não chama a API; o card volta com a animação de drop.
    if (task && to) onStatus(task, to);
  };
  const handleCancel = () => {
    markDragEnd();
    setActive(null);
    setOverId(null);
  };

  const dropValid = overId ? isValid(overId) : false;

  const announcements: Announcements = {
    onDragStart: ({ active: a }) =>
      `Pegou a tarefa ${(a.data.current?.task as Task | undefined)?.title ?? ""}. Use as setas para escolher a coluna e Espaço para soltar.`,
    onDragOver: ({ over }) => {
      if (!over) return "Fora de uma coluna.";
      const to = over.id as WorkTaskStatus;
      return isValid(to)
        ? `Sobre ${STATUS_LABEL[to]}. Pode soltar.`
        : `Sobre ${STATUS_LABEL[to]}. Não é uma mudança válida.`;
    },
    onDragEnd: ({ over }) => {
      const to = over?.id as WorkTaskStatus | undefined;
      return to && isValid(to) ? `Solto em ${STATUS_LABEL[to]}.` : "Voltou para o lugar.";
    },
    onDragCancel: () => "Cancelado. A tarefa voltou para o lugar.",
  };

  return (
    <DndContext
      sensors={sensors}
      // A faixa Bloqueadas aparece durante o drag e desloca as colunas: medir sempre.
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      onDragStart={handleStart}
      onDragOver={handleOver}
      onDragEnd={handleEnd}
      onDragCancel={handleCancel}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable:
            "Para mover, pressione Espaço, use as setas e Espaço de novo para soltar. Esc cancela. Enter abre a tarefa.",
        },
      }}
    >
      <div className="space-y-4">
        {showBlockedLane && (
          <Column
            status="Blocked"
            label="Bloqueadas"
            tasks={byStatus.Blocked}
            active={active}
            valid={isValid("Blocked")}
            onStatus={onStatus}
            newIds={newIds}
            lane
            hint={active && isValid("Blocked") ? "Solte aqui para bloquear" : undefined}
          />
        )}

        <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:snap-none md:grid-cols-4 md:overflow-visible md:px-0">
          {COLUMNS.map((c) => (
            <Column
              key={c.status}
              status={c.status}
              label={c.label}
              tasks={byStatus[c.status]}
              active={active}
              valid={isValid(c.status)}
              onStatus={onStatus}
              newIds={newIds}
              hint={
                active?.status === "Blocked" && isValid(c.status) ? unblockLabel(active) : undefined
              }
              header={
                c.status === "Todo" && !newTaskSlot ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7"
                    onClick={onNewTask}
                    aria-label="Nova tarefa"
                  >
                    <Plus />
                  </Button>
                ) : null
              }
              top={c.status === "Todo" ? newTaskSlot : null}
              footnote={c.status === "Done" ? "últimos 7 dias" : undefined}
            />
          ))}
        </div>
      </div>

      <DragOverlay
        dropAnimation={
          dropValid
            ? null
            : {
                duration: 220,
                easing: "cubic-bezier(0.2, 0, 0, 1)",
                sideEffects: defaultDropAnimationSideEffects({
                  styles: { active: { opacity: "0.4" } },
                }),
              }
        }
      >
        {active ? <TaskCardView task={active} onStatus={() => {}} overlay /> : null}
      </DragOverlay>
    </DndContext>
  );
}

interface ColumnProps {
  status: WorkTaskStatus;
  label: string;
  tasks: Task[];
  active: Task | null;
  valid: boolean;
  onStatus: (task: Task, to: WorkTaskStatus) => boolean;
  newIds?: Set<string>;
  lane?: boolean;
  hint?: string;
  header?: ReactNode;
  top?: ReactNode;
  footnote?: string;
}

function Column({
  status,
  label,
  tasks,
  active,
  valid,
  onStatus,
  newIds,
  lane,
  hint,
  header,
  top,
  footnote,
}: ColumnProps) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const home = active?.status === status;
  const dimmed = !!active && !valid && !home;

  return (
    <section
      ref={setNodeRef}
      aria-label={`${label}, ${tasks.length} ${tasks.length === 1 ? "tarefa" : "tarefas"}`}
      className={cn(
        "flex min-w-0 flex-col gap-2 rounded-xl border border-transparent bg-surface-2/50 p-2 transition-[opacity,border-color,background-color] duration-150",
        lane
          ? "border-danger/30 bg-danger/5"
          : "w-[85vw] max-w-80 shrink-0 snap-start md:w-auto md:max-w-none",
        dimmed && "opacity-40",
        active && valid && "border-dashed border-accent/60",
        isOver && valid && "border-solid border-accent bg-accent/10",
      )}
    >
      <header className="flex h-8 items-center gap-2 px-1">
        <span className={cn("size-2 rounded-full", STATUS_DOT[status])} aria-hidden />
        <h2 className="font-medium" title={footnote ? `${label} (${footnote})` : undefined}>
          {label}
        </h2>
        <span className="tabular text-meta text-text-muted">{tasks.length}</span>
        {footnote && (
          <span className="hidden truncate text-meta text-text-muted xl:inline">· {footnote}</span>
        )}
        <span className="flex-1" />
        {header}
      </header>
      {hint && (
        <p className="rounded-md bg-accent/10 px-2 py-1 text-meta text-accent" aria-hidden>
          {hint}
        </p>
      )}
      {top}
      <ul className={cn("flex flex-col gap-2", lane && "md:grid md:grid-cols-2 xl:grid-cols-4")}>
        {tasks.map((t) => (
          <li key={t.id}>
            <DraggableTaskCard task={t} onStatus={onStatus} isNew={newIds?.has(t.id)} />
          </li>
        ))}
      </ul>
      {tasks.length === 0 && !top && (
        <p className="rounded-lg border border-dashed px-3 py-6 text-center text-meta text-text-muted">
          Nada aqui
        </p>
      )}
    </section>
  );
}
