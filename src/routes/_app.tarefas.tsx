import { createFileRoute, Outlet, useNavigate } from "@tanstack/react-router";
import { CloudOff, LayoutGrid, List, Plus, Search, SquareKanban } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { z } from "zod";
import type { TaskFilters } from "@/api/keys";
import type { Task } from "@/api/types";
import { EmptyState } from "@/components/common/EmptyState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe, useOtherMember } from "@/features/auth/hooks";
import { Board } from "@/features/tasks/Board";
import { NewTaskForm } from "@/features/tasks/NewTaskForm";
import { useTasks } from "@/features/tasks/queries";
import { useStatusFlow } from "@/features/tasks/StatusActions";
import { TaskList } from "@/features/tasks/TaskList";
import { yesterday } from "@/lib/time";
import { cn } from "@/lib/utils";

const searchSchema = z.object({
  view: z.enum(["board", "lista"]).default("board").catch("board"),
  owner: z.enum(["todas", "minhas", "parceiro"]).default("todas").catch("todas"),
  stale: z.boolean().optional().catch(undefined),
  vencidas: z.boolean().optional().catch(undefined),
  status: z.enum(["Todo", "InProgress", "InReview", "Done", "Blocked"]).optional().catch(undefined),
  q: z.string().optional().catch(undefined),
  /** Abre o formulário de nova tarefa (atalho N e palette). */
  nova: z.boolean().optional().catch(undefined),
});

export const Route = createFileRoute("/_app/tarefas")({
  validateSearch: searchSchema,
  component: TarefasPage,
});

const NEW_DOT_MS = 10_000;

function TarefasPage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const me = useMe();
  const other = useOtherMember();
  const status = useStatusFlow();
  const [creating, setCreating] = useState(false);
  const [newIds, setNewIds] = useState<Set<string>>(new Set());

  const filters = useMemo<TaskFilters>(
    () => ({
      ownerId:
        search.owner === "minhas" ? me.id : search.owner === "parceiro" ? other?.id : undefined,
      stale: search.stale || undefined,
      dueBefore: search.vencidas ? yesterday() : undefined,
      status: search.status,
      q: search.q?.trim() || undefined,
    }),
    [search, me.id, other?.id],
  );
  const { data, isLoading, isError, refetch, isFetching } = useTasks(filters);

  // "Vencidas" = prazo até ontem e não concluída.
  const tasks = useMemo(
    () => (data ?? []).filter((t) => !search.vencidas || t.status !== "Done"),
    [data, search.vencidas],
  );

  const set = useCallback(
    (patch: Partial<z.input<typeof searchSchema>>) =>
      navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true }),
    [navigate],
  );

  // `?nova=true` (atalho N global e palette) abre o formulário e sai da URL.
  useEffect(() => {
    if (!search.nova) return;
    setCreating(true);
    set({ nova: undefined });
  }, [search.nova, set]);

  const onCreated = (task: Task) => {
    setNewIds((s) => new Set(s).add(task.id));
    setTimeout(
      () =>
        setNewIds((s) => {
          const next = new Set(s);
          next.delete(task.id);
          return next;
        }),
      NEW_DOT_MS,
    );
  };

  const form = creating ? (
    <NewTaskForm onDone={() => setCreating(false)} onCreated={onCreated} />
  ) : null;

  const otherFirst = other?.displayName.split(" ")[0] ?? "parceiro";
  const ownerChips = [
    { value: "minhas", label: "Minhas" },
    { value: "parceiro", label: `Do ${otherFirst}` },
    { value: "todas", label: "Todas" },
  ] as const;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <SearchBox value={search.q ?? ""} onChange={(q) => set({ q: q || undefined })} />
        <nav aria-label="Visualização" className="flex gap-1 rounded-lg bg-surface-2 p-1">
          {(
            [
              { value: "board", label: "Board", icon: LayoutGrid },
              { value: "lista", label: "Lista", icon: List },
            ] as const
          ).map((v) => (
            <button
              key={v.value}
              type="button"
              aria-pressed={search.view === v.value}
              onClick={() => set({ view: v.value })}
              className={cn(
                "flex min-h-9 items-center gap-1.5 rounded-md px-3 font-medium text-text-muted",
                search.view === v.value && "bg-surface text-text shadow-sm",
              )}
            >
              <v.icon className="size-4" aria-hidden />
              {v.label}
            </button>
          ))}
        </nav>
        <Button onClick={() => setCreating(true)} className="max-sm:flex-1">
          <Plus aria-hidden /> Nova tarefa
          <kbd className="ml-1 hidden rounded border border-accent-fg/30 px-1 text-meta lg:inline">
            N
          </kbd>
        </Button>
      </div>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0">
        {ownerChips.map((c) => (
          <Chip
            key={c.value}
            active={search.owner === c.value}
            onClick={() => set({ owner: c.value })}
          >
            {c.label}
          </Chip>
        ))}
        <span className="mx-1 w-px shrink-0 self-stretch bg-border" aria-hidden />
        <Chip
          active={!!search.stale}
          onClick={() => set({ stale: search.stale ? undefined : true })}
        >
          Paradas
        </Chip>
        <Chip
          active={!!search.vencidas}
          onClick={() => set({ vencidas: search.vencidas ? undefined : true })}
        >
          Vencidas
        </Chip>
        {search.status && (
          <Chip active onClick={() => set({ status: undefined })}>
            Só um status ✕
          </Chip>
        )}
      </div>

      {isLoading ? (
        <BoardSkeleton />
      ) : isError ? (
        <EmptyState
          icon={CloudOff}
          title="Não consegui carregar as tarefas."
          action={<Button onClick={() => refetch()}>Tentar de novo</Button>}
        />
      ) : (
        <div className={cn("transition-opacity", isFetching && "opacity-80")}>
          {search.view === "board" ? (
            <Board
              tasks={tasks}
              onStatus={status.request}
              newTaskSlot={form}
              onNewTask={() => setCreating(true)}
              newIds={newIds}
            />
          ) : (
            <div className="space-y-3">
              {form}
              {tasks.length === 0 ? (
                <EmptyState
                  icon={SquareKanban}
                  title="Nenhuma tarefa com esses filtros."
                  action={
                    <Button variant="outline" onClick={() => setCreating(true)}>
                      Nova tarefa
                    </Button>
                  }
                />
              ) : (
                <TaskList tasks={tasks} onStatus={status.request} newIds={newIds} />
              )}
            </div>
          )}
        </div>
      )}

      {status.dialog}
      <Outlet />
    </div>
  );
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "h-8 shrink-0 rounded-full border px-3 text-meta font-medium transition-colors",
        active
          ? "border-accent bg-accent/15 text-accent"
          : "bg-surface text-text-muted hover:text-text",
      )}
    >
      {children}
    </button>
  );
}

/** Campo de busca com debounce de 200 ms (GET /tasks?q=). */
function SearchBox({ value, onChange }: { value: string; onChange: (q: string) => void }) {
  const [text, setText] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => setText(value), [value]);
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <div className="relative min-w-0 flex-1 basis-56">
      <Search
        className="-translate-y-1/2 pointer-events-none absolute top-1/2 left-3 size-4 text-text-muted"
        aria-hidden
      />
      <Input
        type="search"
        value={text}
        placeholder="Buscar por título"
        aria-label="Buscar tarefas por título"
        className="pl-9 text-base md:text-body"
        onChange={(e) => {
          const next = e.target.value;
          setText(next);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => onChange(next.trim()), 200);
        }}
      />
    </div>
  );
}

function BoardSkeleton() {
  return (
    <div
      className="grid gap-3 md:grid-cols-4"
      role="status"
      aria-busy="true"
      aria-label="Carregando tarefas"
    >
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="space-y-2 rounded-xl bg-surface-2/50 p-2">
          <Skeleton className="h-6 w-28" />
          <Skeleton className="h-20 rounded-lg" />
          <Skeleton className="h-20 rounded-lg" />
        </div>
      ))}
    </div>
  );
}
