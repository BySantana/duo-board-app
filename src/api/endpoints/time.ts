import { api, apiBlob } from "../client";
import type { TimeEntryFilters } from "../keys";
import type {
  DateOnly,
  Guid,
  PagedResult,
  Period,
  TimeCategory,
  TimeEntry,
  TimeEntryInput,
  TimeReport,
  Timer,
  UpdateTimeEntryRequest,
} from "../types";

// ---------- lançamentos
export const listTimeEntries = (filters: TimeEntryFilters = {}) =>
  api<PagedResult<TimeEntry>>("/time-entries", { query: { ...filters } });

/** Todas as páginas (pageSize 100) até completar `totalCount`. */
export async function listAllTimeEntries(
  filters: Omit<TimeEntryFilters, "page" | "pageSize"> = {},
): Promise<TimeEntry[]> {
  const items: TimeEntry[] = [];
  for (let page = 1; page <= 50; page++) {
    const result = await listTimeEntries({ ...filters, page, pageSize: 100 });
    items.push(...result.items);
    if (items.length >= result.totalCount || result.items.length === 0) break;
  }
  return items;
}

export const getTimeEntry = (id: Guid) => api<TimeEntry>(`/time-entries/${id}`);

export const createTimeEntry = (body: TimeEntryInput) =>
  api<TimeEntry>("/time-entries", { method: "POST", body });

export const updateTimeEntry = (id: Guid, body: UpdateTimeEntryRequest) =>
  api<TimeEntry>(`/time-entries/${id}`, { method: "PUT", body });

export const deleteTimeEntry = (id: Guid) => api<void>(`/time-entries/${id}`, { method: "DELETE" });

// ---------- timer
/** 404 `timesheet.timer_not_running` = sem timer. Veja `isTimerNotRunning`. */
export const getTimer = () => api<Timer>("/time/timer");

export const startTimer = (body: {
  category: TimeCategory;
  taskId?: Guid | null;
  note?: string | null;
}) => api<Timer>("/time/timer/start", { method: "POST", body });

export const stopTimer = () => api<TimeEntry>("/time/timer/stop", { method: "POST" });

export const discardTimer = () => api<void>("/time/timer", { method: "DELETE" });

// ---------- fechamento
const periodPath = (year: number, month: number) => `/time/periods/${year}/${month}`;

export const getPeriod = (year: number, month: number) => api<Period>(periodPath(year, month));

export type PeriodCommand =
  | "request-close"
  | "confirm"
  | "reject"
  | "request-reopen"
  | "confirm-reopen"
  | "reject-reopen";

export const COMMANDS_WITH_REASON: ReadonlySet<PeriodCommand> = new Set([
  "reject",
  "request-reopen",
  "reject-reopen",
]);

export function periodAction(year: number, month: number, command: PeriodCommand, reason?: string) {
  return api<Period>(`${periodPath(year, month)}/${command}`, {
    method: "POST",
    body: COMMANDS_WITH_REASON.has(command) ? { reason: reason ?? "" } : undefined,
  });
}

export const getReport = (from: DateOnly, to: DateOnly) =>
  api<TimeReport>("/time/report", { query: { from, to } });

export const exportCsv = (year: number, month: number) =>
  apiBlob("/time/export", { query: { year, month } });
