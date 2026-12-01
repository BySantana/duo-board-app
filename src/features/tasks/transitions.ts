import type { TaskPriority, WorkTaskStatus } from "@/api/types";

/** Tabela do API.md §5. `Blocked` é tratado à parte: só volta para `statusBeforeBlocked`. */
const TRANSITIONS: Record<Exclude<WorkTaskStatus, "Blocked">, WorkTaskStatus[]> = {
  Todo: ["InProgress", "Blocked"],
  InProgress: ["InReview", "Blocked"],
  InReview: ["Done", "InProgress", "Blocked"],
  Done: ["InProgress"],
};

/** Destinos válidos a partir do status atual. */
export function validTargets(
  status: WorkTaskStatus,
  statusBeforeBlocked: WorkTaskStatus | null = null,
): WorkTaskStatus[] {
  if (status === "Blocked") return statusBeforeBlocked ? [statusBeforeBlocked] : [];
  return TRANSITIONS[status];
}

export function canTransition(
  from: WorkTaskStatus,
  to: WorkTaskStatus,
  statusBeforeBlocked: WorkTaskStatus | null = null,
): boolean {
  return validTargets(from, statusBeforeBlocked).includes(to);
}

/** Próximo passo "para frente" (checkbox rápido da home). `null` quando não há. */
export function nextStatus(status: WorkTaskStatus): WorkTaskStatus | null {
  switch (status) {
    case "Todo":
      return "InProgress";
    case "InProgress":
      return "InReview";
    case "InReview":
      return "Done";
    default:
      return null;
  }
}

export const STATUS_LABEL: Record<WorkTaskStatus, string> = {
  Todo: "A fazer",
  InProgress: "Em andamento",
  InReview: "Em revisão",
  Done: "Concluída",
  Blocked: "Bloqueada",
};

export const PRIORITY_LABEL: Record<TaskPriority, string> = {
  Low: "Baixa",
  Normal: "Normal",
  High: "Alta",
  Urgent: "Urgente",
};

/** Texto do botão de avançar: "Mover para Em revisão", "Concluir". */
export function advanceLabel(to: WorkTaskStatus): string {
  return to === "Done" ? "Concluir" : `Mover para ${STATUS_LABEL[to]}`;
}
