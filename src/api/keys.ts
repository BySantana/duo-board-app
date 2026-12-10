import type { DateOnly, Guid, WorkTaskStatus } from "./types";

export interface TaskFilters {
  ownerId?: Guid;
  status?: WorkTaskStatus;
  stale?: boolean;
  q?: string;
  dueBefore?: DateOnly;
  page?: number;
  pageSize?: number;
  /** Só na chave do cache: resultado com todas as páginas (`listAllTasks`). */
  all?: boolean;
}

export interface TimeEntryFilters {
  memberId?: Guid;
  from?: DateOnly;
  to?: DateOnly;
  taskId?: Guid;
  page?: number;
  pageSize?: number;
}

export interface MeetingFilters {
  unread?: boolean;
  page?: number;
  pageSize?: number;
}

export interface PersonalFilters {
  done?: boolean;
  page?: number;
  pageSize?: number;
}

/** Fábrica única de query keys (CLAUDE.md › TanStack Query). */
export const keys = {
  members: () => ["members"] as const,
  me: () => ["me"] as const,
  /** Imagem de um `photoUrl` (que já muda a cada foto nova, pelo `?v=`). */
  photo: (photoUrl: string) => ["photo", photoUrl] as const,
  myWeek: () => ["me", "week"] as const,

  tasksAll: () => ["tasks"] as const,
  tasks: (filters: TaskFilters = {}) => ["tasks", filters] as const,
  task: (id: Guid) => ["task", id] as const,

  timeAll: () => ["time"] as const,
  timeEntriesAll: () => ["time", "entries"] as const,
  timeEntries: (filters: TimeEntryFilters = {}) => ["time", "entries", filters] as const,
  timer: () => ["time", "timer"] as const,
  periodAll: () => ["time", "period"] as const,
  period: (year: number, month: number) => ["time", "period", year, month] as const,
  reportAll: () => ["time", "report"] as const,
  report: (from: DateOnly, to: DateOnly) => ["time", "report", from, to] as const,

  meetingsAll: () => ["meetings"] as const,
  meetings: (filters: MeetingFilters = {}) => ["meetings", filters] as const,
  meeting: (id: Guid) => ["meeting", id] as const,

  capacityAll: () => ["capacity"] as const,
  capacity: (weekStart: DateOnly | "current") => ["capacity", weekStart] as const,
  checkins: (date: DateOnly) => ["checkins", date] as const,

  personalAll: () => ["personal"] as const,
  personal: (filters: PersonalFilters = {}) => ["personal", filters] as const,
} as const;
