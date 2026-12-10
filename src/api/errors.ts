import { ApiError, isApiError } from "./client";

/** Mensagens curtas pt-BR para cada `code` do API.md §3. */
export const ERROR_MESSAGES: Record<string, string> = {
  concurrency_conflict: "Alterado por outra pessoa. Recarreguei, tente de novo.",
  "members.invalid_credentials": "E-mail ou senha inválidos.",
  "members.locked_out": "Muitas tentativas. Aguarde 5 minutos.",
  "members.not_found": "Membro não encontrado.",
  "members.invalid_display_name": "O nome precisa ter de 1 a 80 caracteres.",
  "members.photo_invalid_format": "Use uma foto JPEG, PNG ou WebP.",
  "members.photo_too_large": "A foto passou de 1 MB. Tente outra imagem.",
  "members.photo_not_found": "Você não tem foto.",
  "work.invalid_title": "O título precisa ter de 1 a 120 caracteres.",
  "work.invalid_description": "A descrição pode ter até 2000 caracteres.",
  "work.invalid_estimate": "A estimativa precisa ser maior que zero.",
  "work.invalid_transition": "Essa mudança de status não é permitida.",
  "work.blocked_reason_required": "Informe o motivo do bloqueio (até 500 caracteres).",
  "work.handoff_note_required": "Preencha estado atual, o que foi tentado e o próximo passo.",
  "work.same_owner": "A tarefa já é dessa pessoa.",
  "work.owner_not_found": "O dono escolhido não é um membro.",
  "work.task_not_found": "Tarefa não encontrada.",
  "work.task_has_time_entries": "A tarefa tem horas lançadas e não pode ser excluída.",
  "timesheet.invalid_duration": "A duração precisa ser de 1 min a 16h.",
  "timesheet.daily_limit_exceeded": "Passaria de 16h no dia.",
  "timesheet.future_date": "Não dá para lançar em data futura.",
  "timesheet.invalid_note": "A nota pode ter até 300 caracteres.",
  "timesheet.invalid_duration_input": "Informe a duração ou o início e o fim.",
  "timesheet.invalid_range": "O fim está antes do início.",
  "timesheet.period_locked": "Esse mês está em fechamento ou fechado.",
  "timesheet.not_owner": "Só quem lançou pode alterar esse lançamento.",
  "timesheet.entry_not_found": "Lançamento não encontrado.",
  "timesheet.task_not_found": "A tarefa escolhida não existe mais.",
  "timesheet.timer_already_running": "Já existe um timer rodando.",
  "timesheet.timer_not_running": "Nenhum timer rodando.",
  "timesheet.invalid_period": "Mês inválido.",
  "timesheet.invalid_period_state": "Essa ação não vale no status atual do mês.",
  "timesheet.already_confirmed": "Você já confirmou. Falta a outra pessoa.",
  "timesheet.reason_required": "Informe o motivo (até 500 caracteres).",
  "meetings.invalid_title": "O título precisa ter de 1 a 120 caracteres.",
  "meetings.invalid_duration": "A duração precisa ser de 1 min a 16h.",
  "meetings.invalid_summary": "O resumo pode ter até 4000 caracteres.",
  "meetings.invalid_text": "O texto precisa ter de 1 a 500 caracteres.",
  "meetings.not_found": "Reunião não encontrada.",
  "meetings.decision_not_found": "Decisão não encontrada.",
  "meetings.action_item_not_found": "Item de ação não encontrado.",
  "meetings.action_item_already_converted": "Esse item já virou tarefa.",
  "meetings.owner_required": "Escolha o dono da tarefa.",
  "meetings.owner_not_found": "O dono escolhido não é um membro.",
  "meetings.time_entry_locked": "As horas desta reunião estão num mês travado. Reabra o mês antes.",
  "capacity.invalid_week_start": "A semana precisa começar numa segunda-feira.",
  "capacity.invalid_note": "A nota pode ter até 200 caracteres.",
  "checkins.invalid_text": "Preencha o que fez e o que vem a seguir (até 1000 caracteres).",
  "checkins.future_date": "Não dá para fazer check-in no futuro.",
  "personal.invalid_title": "O título precisa ter de 1 a 120 caracteres.",
  "personal.item_not_found": "Item não encontrado.",
};

export const GENERIC_ERROR = "Algo deu errado. Tente de novo.";

/** Mensagem para exibir: mapa do `code` → `detail` → genérica. */
export function errorMessage(err: unknown): string {
  if (!isApiError(err)) return GENERIC_ERROR;
  if (err.status === 0) return "Sem conexão com o servidor.";
  if (err.code && ERROR_MESSAGES[err.code]) return ERROR_MESSAGES[err.code] as string;
  if (err.status === 403) return "Você não tem permissão para isso.";
  return err.detail ?? GENERIC_ERROR;
}

export function hasCode(err: unknown, code: string): err is ApiError {
  return isApiError(err) && err.code === code;
}

export const isConflict = (err: unknown) => hasCode(err, "concurrency_conflict");
export const isLocked = (err: unknown) => hasCode(err, "timesheet.period_locked");
export const isNetworkError = (err: unknown): err is ApiError =>
  isApiError(err) && err.status === 0;
export const isNotFound = (err: unknown): err is ApiError => isApiError(err) && err.status === 404;
export const isForbidden = (err: unknown): err is ApiError => isApiError(err) && err.status === 403;
export const isUnauthorized = (err: unknown): err is ApiError =>
  isApiError(err) && err.status === 401;

/** Erros esperados que significam "estado vazio", não falha. */
export const isTimerNotRunning = (err: unknown) => hasCode(err, "timesheet.timer_not_running");
export const isMeetingNotFound = (err: unknown) => hasCode(err, "meetings.not_found");

export { ApiError, isApiError };
