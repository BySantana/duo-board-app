import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { putCapacity } from "@/api/endpoints/capacity";
import { errorMessage } from "@/api/errors";
import { keys } from "@/api/keys";
import type { CapacityLevel, DateOnly, Guid, MemberSignal, MyWeek } from "@/api/types";
import { capacityKey } from "./queries";

interface SetCapacityVars {
  weekStart: DateOnly;
  level: CapacityLevel;
  /** Mande a nota atual para não apagá-la ao trocar só o nível. */
  note: string | null;
}

/**
 * Sinal de capacidade do usuário logado. Otimista na grade da semana e no /me/week,
 * com rollback no erro.
 */
export function useSetCapacity(memberId: Guid) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ weekStart, level, note }: SetCapacityVars) =>
      putCapacity(weekStart, { level, note }),
    onMutate: async ({ weekStart, level, note }) => {
      const key = capacityKey(weekStart);
      await Promise.all([
        queryClient.cancelQueries({ queryKey: key }),
        queryClient.cancelQueries({ queryKey: keys.myWeek() }),
      ]);
      const previous = {
        signals: queryClient.getQueryData<MemberSignal[]>(key),
        week: queryClient.getQueryData<MyWeek>(keys.myWeek()),
      };
      queryClient.setQueryData<MemberSignal[]>(key, (list) =>
        list?.map((s) =>
          s.memberId === memberId
            ? { ...s, level, note, updatedAt: s.updatedAt ?? new Date().toISOString() }
            : s,
        ),
      );
      queryClient.setQueryData<MyWeek>(keys.myWeek(), (week) =>
        week && week.weekStart === weekStart
          ? {
              ...week,
              capacity: week.capacity.map((c) =>
                c.memberId === memberId ? { ...c, level, note } : c,
              ),
            }
          : week,
      );
      return { key, previous };
    },
    onSuccess: (signal, _vars, context) => {
      queryClient.setQueryData<MemberSignal[]>(context.key, (list) =>
        list?.map((s) =>
          s.memberId === signal.memberId
            ? { ...s, level: signal.level, note: signal.note, updatedAt: signal.updatedAt }
            : s,
        ),
      );
    },
    onError: (err, _vars, context) => {
      if (context) {
        queryClient.setQueryData(context.key, context.previous.signals);
        queryClient.setQueryData(keys.myWeek(), context.previous.week);
      }
      toast.error(errorMessage(err));
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: keys.capacityAll() });
      queryClient.invalidateQueries({ queryKey: keys.myWeek() });
    },
  });
}
