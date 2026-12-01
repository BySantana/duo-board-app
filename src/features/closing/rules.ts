import type { PeriodCommand } from "@/api/endpoints/time";
import type { MemberRole, Period, PeriodAction, PeriodStatus } from "@/api/types";

export interface ClosingButton {
  command: PeriodCommand;
  label: string;
  /** Rejeitar, recusar e pedir reabertura pedem motivo (≤ 500). */
  needsReason: boolean;
}

export interface ClosingButtons {
  /** No máximo um botão primário por vez. */
  primary: ClosingButton | null;
  secondary: ClosingButton[];
  /** Quem pediu e está esperando o outro membro. */
  waiting: boolean;
}

const b = (command: PeriodCommand, label: string): ClosingButton => ({
  command,
  label,
  needsReason: command === "reject" || command === "request-reopen" || command === "reject-reopen",
});

/**
 * Regra de botões do API.md §6:
 * - `PendingConfirmation`: "Confirmar" só se a confirmação do meu papel é `null`.
 *   Rejeitar vale para qualquer um (para quem pediu, é "Cancelar pedido").
 * - `PendingReopen`: "Confirmar reabertura" só se `reopenRequestedBy` ≠ meu papel.
 *   Recusar vale para qualquer um (para quem pediu, é "Cancelar pedido").
 */
export function closingButtons(period: Period, role: MemberRole): ClosingButtons {
  switch (period.status) {
    case "Open":
      return { primary: b("request-close", "Pedir fechamento"), secondary: [], waiting: false };
    case "PendingConfirmation": {
      const mine = role === "Titular" ? period.confirmedByTitularAt : period.confirmedByParceiroAt;
      return mine === null
        ? {
            primary: b("confirm", "Confirmar fechamento"),
            secondary: [b("reject", "Rejeitar")],
            waiting: false,
          }
        : { primary: null, secondary: [b("reject", "Cancelar pedido")], waiting: true };
    }
    case "Closed":
      return {
        primary: null,
        secondary: [b("request-reopen", "Pedir reabertura")],
        waiting: false,
      };
    case "PendingReopen":
      return period.reopenRequestedBy !== role
        ? {
            primary: b("confirm-reopen", "Confirmar reabertura"),
            secondary: [b("reject-reopen", "Recusar reabertura")],
            waiting: false,
          }
        : { primary: null, secondary: [b("reject-reopen", "Cancelar pedido")], waiting: true };
  }
}

export const STATUS_LABEL: Record<PeriodStatus, string> = {
  Open: "Aberto",
  PendingConfirmation: "Aguardando confirmação",
  Closed: "Fechado",
  PendingReopen: "Aguardando reabertura",
};

/** Frase da timeline: "{nome} {verbo}". */
export const LOG_VERB: Record<PeriodAction, string> = {
  CloseRequested: "pediu o fechamento",
  Confirmed: "confirmou o fechamento",
  Closed: "fechou o mês",
  Rejected: "rejeitou o fechamento",
  ReopenRequested: "pediu a reabertura",
  Reopened: "reabriu o mês",
  ReopenRejected: "recusou a reabertura",
};

/** Título e texto do diálogo de motivo para cada comando. */
export const REASON_COPY: Partial<Record<PeriodCommand, { title: string; placeholder: string }>> = {
  reject: { title: "Rejeitar o fechamento", placeholder: "O que precisa ser corrigido?" },
  "request-reopen": { title: "Pedir reabertura", placeholder: "Por que reabrir o mês?" },
  "reject-reopen": { title: "Recusar a reabertura", placeholder: "Por que manter fechado?" },
};
