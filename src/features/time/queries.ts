import { type QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isApiError } from "@/api/client";
import {
  createTimeEntry,
  deleteTimeEntry,
  discardTimer,
  getPeriod,
  getTimer,
  listAllTimeEntries,
  startTimer,
  stopTimer,
  updateTimeEntry,
} from "@/api/endpoints/time";
import { isTimerNotRunning } from "@/api/errors";
import { keys } from "@/api/keys";
import type {
  DateOnly,
  Guid,
  Period,
  TimeCategory,
  TimeEntryInput,
  Timer,
  UpdateTimeEntryRequest,
} from "@/api/types";
import { monthName, monthOf } from "@/lib/time";

export const DAILY_LIMIT = 960;

// ------------------------------------------------------------ lançamentos

export function useTimeEntries(filters: {
  memberId?: Guid;
  from?: DateOnly;
  to?: DateOnly;
  taskId?: Guid;
}) {
  return useQuery({
    queryKey: keys.timeEntries(filters),
    queryFn: () => listAllTimeEntries(filters),
  });
}

/** Minutos que o membro já lançou na data (para "restam X hoje"). */
export function useDayTotal(memberId: Guid, date: DateOnly, excludeEntryId?: Guid) {
  const query = useTimeEntries({ memberId, from: date, to: date });
  const total = (query.data ?? [])
    .filter((e) => e.memberId === memberId && e.date === date && e.id !== excludeEntryId)
    .reduce((sum, e) => sum + e.durationMinutes, 0);
  return { total, remaining: Math.max(0, DAILY_LIMIT - total), isLoading: query.isLoading };
}

/** Tudo que muda quando um lançamento muda. */
export function invalidateTime(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: keys.timeEntriesAll() }),
    queryClient.invalidateQueries({ queryKey: keys.reportAll() }),
    queryClient.invalidateQueries({ queryKey: keys.timer() }),
  ]);
}

export function useCreateEntry() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: TimeEntryInput) => createTimeEntry(body),
    onSuccess: () => invalidateTime(queryClient),
  });
}

export function useUpdateEntry() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: Guid; body: UpdateTimeEntryRequest }) =>
      updateTimeEntry(id, body),
    onSuccess: () => invalidateTime(queryClient),
  });
}

export function useDeleteEntry() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: Guid) => deleteTimeEntry(id),
    onSettled: () => invalidateTime(queryClient),
  });
}

// ------------------------------------------------------------ timer

/** `null` = sem timer (404 `timer_not_running` não é erro). */
export function useTimer() {
  return useQuery({
    queryKey: keys.timer(),
    queryFn: async (): Promise<Timer | null> => {
      try {
        return await getTimer();
      } catch (err) {
        if (isTimerNotRunning(err)) return null;
        throw err;
      }
    },
  });
}

export function useStartTimer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { category: TimeCategory; taskId?: Guid | null; note?: string | null }) =>
      startTimer(body),
    onSuccess: (timer) => queryClient.setQueryData(keys.timer(), timer),
  });
}

export function useStopTimer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: stopTimer,
    onSuccess: async () => {
      queryClient.setQueryData(keys.timer(), null);
      await invalidateTime(queryClient);
    },
  });
}

export function useDiscardTimer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: discardTimer,
    onSuccess: () => queryClient.setQueryData(keys.timer(), null),
    onError: (err) => {
      // já não havia timer: estado local estava velho
      if (isTimerNotRunning(err)) queryClient.setQueryData(keys.timer(), null);
    },
  });
}

// ------------------------------------------------------------ período

export function usePeriod(year: number, month: number, enabled = true) {
  return useQuery({
    queryKey: keys.period(year, month),
    queryFn: () => getPeriod(year, month),
    enabled: enabled && year > 0 && month > 0,
  });
}

const STATUS_TEXT: Record<Exclude<Period["status"], "Open">, string> = {
  PendingConfirmation: "está em fechamento",
  Closed: "está fechado",
  PendingReopen: "está aguardando reabertura",
};

/** Se o mês da data não está `Open`, devolve a explicação ("Novembro está em fechamento"). */
export function usePeriodLock(date: DateOnly | null) {
  const { year, month } = date ? monthOf(date) : { year: 0, month: 0 };
  const query = usePeriod(year, month, !!date);
  const status = query.data?.status;
  const locked = !!status && status !== "Open";
  const name = month ? monthName(month) : "";
  return {
    locked,
    year,
    month,
    isLoading: query.isLoading,
    message:
      status && status !== "Open"
        ? `${name.charAt(0).toUpperCase()}${name.slice(1)} ${STATUS_TEXT[status]}. Lançamentos travados.`
        : null,
  };
}

export const isDailyLimit = (err: unknown) =>
  isApiError(err) && err.code === "timesheet.daily_limit_exceeded";
