import { type QueryClient, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  changeTaskStatus,
  createTask,
  deleteTask,
  reassignTask,
  toUpdateRequest,
  updateTask,
} from "@/api/endpoints/tasks";
import { errorMessage, isConflict } from "@/api/errors";
import { keys, type TaskFilters } from "@/api/keys";
import type {
  CreateTaskRequest,
  Guid,
  PagedResult,
  Task,
  TaskDetails,
  UpdateTaskRequest,
  WorkTaskStatus,
} from "@/api/types";
import { useOtherMember } from "@/features/auth/hooks";
import { STATUS_LABEL } from "./transitions";

type Snapshot = Array<[readonly unknown[], unknown]>;

/** Aplica `fn` à tarefa em todas as listas `['tasks', …]` e no detalhe `['task', id]`. */
function patchTaskEverywhere(qc: QueryClient, id: Guid, fn: (t: Task) => Task) {
  qc.setQueriesData<PagedResult<Task>>({ queryKey: keys.tasksAll() }, (page) =>
    page ? { ...page, items: page.items.map((t) => (t.id === id ? fn(t) : t)) } : page,
  );
  qc.setQueryData<TaskDetails>(keys.task(id), (d) => (d ? { ...d, task: fn(d.task) } : d));
}

/** Guarda listas e detalhe para rollback. */
async function snapshot(qc: QueryClient, id: Guid): Promise<Snapshot> {
  await qc.cancelQueries({ queryKey: keys.tasksAll() });
  await qc.cancelQueries({ queryKey: keys.task(id) });
  return [
    ...qc.getQueriesData({ queryKey: keys.tasksAll() }),
    [keys.task(id), qc.getQueryData(keys.task(id))],
  ];
}

function restore(qc: QueryClient, snap: Snapshot | undefined) {
  for (const [key, data] of snap ?? []) qc.setQueryData(key, data);
}

/**
 * Versão mais recente que o cache conhece (detalhe ou listas). Com as mutations em fila
 * (`scope`), a segunda edição seguida já sai com a version devolvida pela primeira.
 */
function latest(qc: QueryClient, task: Task): Task {
  const detail = qc.getQueryData<TaskDetails>(keys.task(task.id))?.task;
  if (detail && detail.version >= task.version) return detail;
  for (const [, page] of qc.getQueriesData<PagedResult<Task>>({ queryKey: keys.tasksAll() })) {
    const found = page?.items.find((t) => t.id === task.id);
    if (found && found.version > task.version) return found;
  }
  return task;
}

/** Todas as escritas de tarefa em fila, uma por vez. */
const SCOPE = { id: "tasks" };

/** Qualquer mudança de tarefa → `tasks`, `task/id`, `me/week`. */
export function invalidateTask(qc: QueryClient, id?: Guid) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: keys.tasksAll() }),
    id ? qc.invalidateQueries({ queryKey: keys.task(id) }) : undefined,
    qc.invalidateQueries({ queryKey: keys.myWeek() }),
  ]);
}

function useConflictMessage() {
  const other = useOtherMember();
  return (err: unknown) =>
    isConflict(err)
      ? `Alterado por ${other?.displayName ?? "outra pessoa"}. Recarreguei, tente de novo.`
      : errorMessage(err);
}

/** Troca de status otimista (board, lista, detalhe). Rollback e refetch em erro. */
export function useChangeStatus() {
  const qc = useQueryClient();
  const message = useConflictMessage();

  return useMutation({
    mutationFn: ({
      task,
      to,
      blockedReason,
    }: {
      task: Task;
      to: WorkTaskStatus;
      blockedReason?: string;
    }) =>
      changeTaskStatus(task.id, {
        status: to,
        blockedReason: to === "Blocked" ? blockedReason : null,
        version: latest(qc, task).version,
      }),
    scope: SCOPE,
    onMutate: async ({ task, to, blockedReason }) => {
      const snap = await snapshot(qc, task.id);
      patchTaskEverywhere(qc, task.id, (t) => ({
        ...t,
        status: to,
        statusBeforeBlocked: to === "Blocked" ? t.status : null,
        blockedReason: to === "Blocked" ? (blockedReason ?? null) : null,
        completedAt: to === "Done" ? new Date().toISOString() : null,
      }));
      return { snap };
    },
    onSuccess: (updated, { to }) => {
      patchTaskEverywhere(qc, updated.id, () => updated);
      toast.success(
        to === "Done"
          ? "Tarefa concluída"
          : to === "Blocked"
            ? "Tarefa bloqueada"
            : `Movida para ${STATUS_LABEL[to]}`,
      );
    },
    onError: (err, _vars, ctx) => {
      restore(qc, ctx?.snap);
      toast.error(message(err));
    },
    onSettled: (_d, _e, { task }) => invalidateTask(qc, task.id),
  });
}

/** PUT com todos os campos, montado a partir da tarefa atual. */
export function useUpdateTask() {
  const qc = useQueryClient();
  const message = useConflictMessage();

  return useMutation({
    mutationFn: ({ task, patch }: { task: Task; patch: Partial<UpdateTaskRequest> }) =>
      updateTask(task.id, toUpdateRequest(latest(qc, task), patch)),
    scope: SCOPE,
    onMutate: async ({ task, patch }) => {
      const snap = await snapshot(qc, task.id);
      patchTaskEverywhere(qc, task.id, (t) => ({ ...t, ...patch, version: t.version }));
      return { snap };
    },
    onSuccess: (updated) => patchTaskEverywhere(qc, updated.id, () => updated),
    onError: (err, _vars, ctx) => {
      restore(qc, ctx?.snap);
      toast.error(message(err));
    },
    onSettled: (_d, _e, { task }) => invalidateTask(qc, task.id),
  });
}

export function useCreateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateTaskRequest) => createTask(body),
    onSuccess: (created) => {
      // Só nas listas sem filtro de status ou de "A fazer" (o board busca uma lista por status).
      qc.setQueriesData<PagedResult<Task>>(
        {
          queryKey: keys.tasksAll(),
          predicate: (q) => {
            const status = (q.queryKey[1] as TaskFilters | undefined)?.status;
            return !status || status === "Todo";
          },
        },
        (page) =>
          page
            ? { ...page, items: [...page.items, created], totalCount: page.totalCount + 1 }
            : page,
      );
      return invalidateTask(qc);
    },
  });
}

export function useReassignTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      task,
      ...note
    }: {
      task: Task;
      newOwnerId: Guid;
      currentState: string;
      tried: string;
      nextStep: string;
    }) => reassignTask(task.id, { ...note, version: latest(qc, task).version }),
    scope: SCOPE,
    onSuccess: (updated) => {
      patchTaskEverywhere(qc, updated.id, () => updated);
      return invalidateTask(qc, updated.id);
    },
  });
}

/**
 * Excluir: remove do cache e invalida `tasks`, `me/week`, `time/report` e a reunião de origem.
 * Erros (inclusive `work.task_has_time_entries`) ficam para o dialog tratar.
 */
export function useDeleteTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (task: Task) => deleteTask(task.id),
    onSuccess: (_data, task) => {
      qc.setQueriesData<PagedResult<Task>>({ queryKey: keys.tasksAll() }, (page) =>
        page
          ? {
              ...page,
              items: page.items.filter((t) => t.id !== task.id),
              totalCount: Math.max(0, page.totalCount - 1),
            }
          : page,
      );
      qc.removeQueries({ queryKey: keys.task(task.id), exact: true });
      return Promise.all([
        qc.invalidateQueries({ queryKey: keys.tasksAll() }),
        qc.invalidateQueries({ queryKey: keys.myWeek() }),
        qc.invalidateQueries({ queryKey: keys.reportAll() }),
        task.sourceMeetingId
          ? qc.invalidateQueries({ queryKey: keys.meeting(task.sourceMeetingId) })
          : undefined,
      ]);
    },
  });
}
