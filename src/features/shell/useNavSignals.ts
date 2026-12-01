import { useMyWeek } from "@/features/week/queries";

/** Badge de reuniões não lidas e ponto de alerta em Tarefas (vencidas do usuário). */
export function useNavSignals() {
  const { data } = useMyWeek();
  return {
    unreadMeetings: data?.unreadMeetings.length ?? 0,
    tasksAlert: data?.tasks.some((t) => t.overdue) ?? false,
  };
}
