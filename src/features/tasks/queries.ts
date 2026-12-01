import { useQueries, useQuery } from "@tanstack/react-query";
import { getCurrentCapacity } from "@/api/endpoints/capacity";
import { getMeeting } from "@/api/endpoints/meetings";
import { getTask, listAllTasks, listTasks } from "@/api/endpoints/tasks";
import { listAllTimeEntries } from "@/api/endpoints/time";
import { isMeetingNotFound } from "@/api/errors";
import { keys, type TaskFilters } from "@/api/keys";
import type { Guid, Meeting, PagedResult, Task, WorkTaskStatus } from "@/api/types";

const ALL = { pageSize: 100 } as const;

/** Todas as tarefas (até 100), para resolver títulos a partir de `taskId`. */
export function useAllTasks() {
  return useQuery({
    queryKey: keys.tasks(ALL),
    queryFn: () => listTasks(ALL),
    select: (page) => page.items,
  });
}

export function useTaskIndex(): Map<Guid, Task> {
  const { data } = useAllTasks();
  return new Map((data ?? []).map((t) => [t.id, t]));
}

const STATUSES: WorkTaskStatus[] = ["Blocked", "Todo", "InProgress", "InReview", "Done"];

/**
 * Tarefas com filtros de servidor (board e lista).
 * O `GET /tasks` ordena pelas atualizadas há mais tempo e aceita um status por vez: uma busca
 * única de 100 acabaria cheia de concluídas antigas. Por isso, sem filtro de status, busca cada
 * status em paralelo, com todas as páginas (docs/API-GAPS.md #4).
 */
export function useTasks(filters: Omit<TaskFilters, "page" | "pageSize">) {
  const statuses = filters.status ? [filters.status] : STATUSES;
  const results = useQueries({
    queries: statuses.map((status) => {
      const query = { ...filters, status, all: true };
      return {
        queryKey: keys.tasks(query),
        queryFn: ({ signal }: { signal: AbortSignal }) =>
          listAllTasks({ ...filters, status }, signal),
        placeholderData: (previous: PagedResult<Task> | undefined) => previous,
      };
    }),
  });

  const items = results
    .flatMap((r) => r.data?.items ?? [])
    .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
  return {
    data: results.every((r) => r.data) ? items : undefined,
    isLoading: results.some((r) => r.isLoading),
    isError: results.some((r) => r.isError),
    isFetching: results.some((r) => r.isFetching),
    refetch: () => Promise.all(results.map((r) => r.refetch())),
  };
}

export function useTask(id: Guid) {
  return useQuery({ queryKey: keys.task(id), queryFn: () => getTask(id) });
}

/** Lançamentos da tarefa (de qualquer membro), para estimativa vs. lançado e exclusão. */
export function useTaskTime(taskId: Guid) {
  const query = useQuery({
    queryKey: keys.timeEntries({ taskId }),
    queryFn: () => listAllTimeEntries({ taskId }),
  });
  const total = (query.data ?? []).reduce((sum, e) => sum + e.durationMinutes, 0);
  return { ...query, total, count: query.data?.length ?? 0 };
}

export type SourceMeeting = { deleted: false; meeting: Meeting } | { deleted: true };

/**
 * Reunião de origem. 404 `meetings.not_found` = "reunião excluída": vira dado (sem toast)
 * e fica em cache para não refazer a chamada.
 */
export function useSourceMeeting(meetingId: Guid | null) {
  return useQuery({
    queryKey: ["meeting", meetingId, "source"] as const,
    enabled: !!meetingId,
    staleTime: Number.POSITIVE_INFINITY,
    queryFn: async (): Promise<SourceMeeting> => {
      try {
        return { deleted: false, meeting: await getMeeting(meetingId as Guid) };
      } catch (err) {
        if (isMeetingNotFound(err)) return { deleted: true };
        throw err;
      }
    },
  });
}

export function useCurrentCapacity() {
  return useQuery({ queryKey: keys.capacity("current"), queryFn: getCurrentCapacity });
}
