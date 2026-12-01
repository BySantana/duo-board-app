import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { updatePersonalItem } from "@/api/endpoints/personal";
import { changeTaskStatus } from "@/api/endpoints/tasks";
import { errorMessage, isConflict } from "@/api/errors";
import { keys } from "@/api/keys";
import type { MyWeek, WorkTaskStatus } from "@/api/types";
import { useOtherMember } from "@/features/auth/hooks";
import { STATUS_LABEL } from "@/features/tasks/transitions";

type WeekTask = MyWeek["tasks"][number];

/**
 * Muda o status direto da home, com a `version` do item do /me/week.
 * Otimista no cache de ['me','week']; invalida `tasks` depois.
 */
export function useAdvanceTask() {
  const queryClient = useQueryClient();
  const other = useOtherMember();

  return useMutation({
    mutationFn: ({ task, to }: { task: WeekTask; to: WorkTaskStatus }) =>
      changeTaskStatus(task.id, { status: to, version: task.version }),
    onMutate: async ({ task, to }) => {
      await queryClient.cancelQueries({ queryKey: keys.myWeek() });
      const previous = queryClient.getQueryData<MyWeek>(keys.myWeek());
      queryClient.setQueryData<MyWeek>(keys.myWeek(), (week) =>
        week
          ? {
              ...week,
              // Concluída sai da lista (o /me/week só traz não concluídas).
              tasks:
                to === "Done"
                  ? week.tasks.filter((t) => t.id !== task.id)
                  : week.tasks.map((t) => (t.id === task.id ? { ...t, status: to } : t)),
            }
          : week,
      );
      return { previous };
    },
    onSuccess: (updated, { to }) => {
      // Usa a version nova para a próxima mudança sem esperar o refetch.
      queryClient.setQueryData<MyWeek>(keys.myWeek(), (week) =>
        week
          ? {
              ...week,
              tasks: week.tasks.map((t) =>
                t.id === updated.id
                  ? { ...t, status: updated.status, version: updated.version }
                  : t,
              ),
            }
          : week,
      );
      toast.success(to === "Done" ? "Tarefa concluída" : `Movida para ${STATUS_LABEL[to]}`);
    },
    onError: (err, _vars, context) => {
      if (context?.previous) queryClient.setQueryData(keys.myWeek(), context.previous);
      toast.error(
        isConflict(err)
          ? `Alterado por ${other?.displayName ?? "outra pessoa"}. Recarreguei, tente de novo.`
          : errorMessage(err),
      );
    },
    onSettled: (_data, _err, { task }) => {
      queryClient.invalidateQueries({ queryKey: keys.myWeek() });
      queryClient.invalidateQueries({ queryKey: keys.tasksAll() });
      queryClient.invalidateQueries({ queryKey: keys.task(task.id) });
    },
  });
}

/** Marca item pessoal como feito pela home. Otimista: some da lista. */
export function useCompletePersonal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (item: MyWeek["personalItems"][number]) =>
      updatePersonalItem(item.id, { title: item.title, done: true, dueDate: item.dueDate }),
    onMutate: async (item) => {
      await queryClient.cancelQueries({ queryKey: keys.myWeek() });
      const previous = queryClient.getQueryData<MyWeek>(keys.myWeek());
      queryClient.setQueryData<MyWeek>(keys.myWeek(), (week) =>
        week
          ? { ...week, personalItems: week.personalItems.filter((p) => p.id !== item.id) }
          : week,
      );
      return { previous };
    },
    onError: (err, _item, context) => {
      if (context?.previous) queryClient.setQueryData(keys.myWeek(), context.previous);
      toast.error(errorMessage(err));
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: keys.myWeek() });
      queryClient.invalidateQueries({ queryKey: keys.personalAll() });
    },
  });
}
