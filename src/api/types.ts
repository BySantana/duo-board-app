/**
 * Tipos da API DuoBoard, copiados de docs/API.md §13 sem alterar nomes.
 * Fronteira com a API: não edite sem atualizar o contrato.
 */
// ---------- comuns ----------
export type Guid = string;
export type DateOnly = string; // "yyyy-MM-dd"
export type Instant = string; // ISO 8601, UTC

export interface PagedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
}

export interface Problem {
  type?: string;
  title?: string;
  status: number;
  detail?: string;
  code?: string; // ausente em erros de autenticação e de formato
  traceId?: string;
}

// ---------- auth / members ----------
export interface TokenResponse {
  tokenType: "Bearer";
  accessToken: string;
  expiresIn: number; // segundos
  refreshToken: string;
}

export type MemberRole = "Titular" | "Parceiro";

export interface Member {
  id: Guid;
  displayName: string;
  role: MemberRole;
  /** Relativo à origem da API ("/api/v1/members/{id}/photo?v=..."); exige token. null = sem foto. */
  photoUrl: string | null;
}
export interface CurrentMember extends Member {
  email: string;
}
export interface UpdateProfileRequest {
  displayName: string;
}

// ---------- work ----------
export type WorkTaskStatus = "Todo" | "InProgress" | "InReview" | "Done" | "Blocked";
export type TaskPriority = "Low" | "Normal" | "High" | "Urgent";
export type TaskActivityKind = "Created" | "StatusChanged" | "OwnerChanged" | "DueDateChanged";

export interface Task {
  id: Guid;
  title: string;
  description: string | null;
  ownerId: Guid;
  status: WorkTaskStatus;
  /** Preenchido só com status "Blocked": o status para o qual a tarefa pode voltar. */
  statusBeforeBlocked: WorkTaskStatus | null;
  blockedReason: string | null;
  priority: TaskPriority;
  dueDate: DateOnly | null;
  estimateMinutes: number | null;
  /** Reunião de origem. Pode apontar para uma reunião já excluída (GET devolve 404). */
  sourceMeetingId: Guid | null;
  createdById: Guid;
  createdAt: Instant;
  updatedAt: Instant;
  completedAt: Instant | null;
  version: number;
}

export interface TaskActivity {
  kind: TaskActivityKind;
  actorId: Guid;
  occurredAt: Instant;
  from: string | null;
  to: string | null;
}

export interface HandoffNote {
  fromOwnerId: Guid;
  toOwnerId: Guid;
  currentState: string;
  tried: string;
  nextStep: string;
  authorId: Guid;
  createdAt: Instant;
}

export interface TaskDetails {
  task: Task;
  activities: TaskActivity[];
  handoffs: HandoffNote[];
}

export interface CreateTaskRequest {
  title: string;
  description?: string | null;
  ownerId: Guid;
  priority?: TaskPriority;
  dueDate?: DateOnly | null;
  estimateMinutes?: number | null;
}

export interface UpdateTaskRequest {
  title: string;
  description: string | null;
  priority: TaskPriority;
  dueDate: DateOnly | null;
  estimateMinutes: number | null;
  version: number;
}

export interface ChangeTaskStatusRequest {
  status: WorkTaskStatus;
  blockedReason?: string | null;
  version: number;
}

export interface ReassignTaskRequest {
  newOwnerId: Guid;
  currentState: string;
  tried: string;
  nextStep: string;
  version: number;
}

// ---------- timesheet ----------
export type TimeCategory = "Development" | "Meeting" | "Review" | "Support" | "Planning" | "Other";
export type PeriodStatus = "Open" | "PendingConfirmation" | "Closed" | "PendingReopen";
export type PeriodAction =
  | "CloseRequested"
  | "Confirmed"
  | "Closed"
  | "Rejected"
  | "ReopenRequested"
  | "Reopened"
  | "ReopenRejected";

export interface TimeEntry {
  id: Guid;
  memberId: Guid;
  date: DateOnly;
  durationMinutes: number;
  category: TimeCategory;
  taskId: Guid | null;
  meetingId: Guid | null;
  note: string | null;
  createdAt: Instant;
  updatedAt: Instant;
  version: number;
}

/** Use date + durationMinutes OU start + end. */
export type TimeEntryInput =
  | {
      date: DateOnly;
      durationMinutes: number;
      category: TimeCategory;
      taskId?: Guid | null;
      note?: string | null;
    }
  | {
      start: Instant;
      end: Instant;
      category: TimeCategory;
      taskId?: Guid | null;
      note?: string | null;
    };

export type UpdateTimeEntryRequest = TimeEntryInput & { version: number };

export interface Timer {
  startedAt: Instant;
  category: TimeCategory;
  taskId: Guid | null;
  note: string | null;
}

export interface MemberTotals {
  memberId: Guid;
  displayName: string;
  totalMinutes: number;
  percentage: number;
  deviationFromHalfPercentagePoints: number;
  deviationFromHalfMinutes: number;
  byCategory: Record<TimeCategory, number>;
}

export interface TaskTotals {
  taskId: Guid | null;
  totalMinutes: number;
  byMember: Record<Guid, number>;
}

export interface TimeReport {
  from: DateOnly;
  to: DateOnly;
  totalMinutes: number;
  members: MemberTotals[];
  tasks: TaskTotals[];
}

export interface PeriodLog {
  action: PeriodAction;
  memberId: Guid;
  role: MemberRole;
  reason: string | null;
  occurredAt: Instant;
}

export interface Period {
  year: number;
  month: number;
  status: PeriodStatus;
  confirmedByTitularAt: Instant | null;
  confirmedByParceiroAt: Instant | null;
  closedAt: Instant | null;
  reopenRequestedBy: MemberRole | null;
  logs: PeriodLog[];
  snapshots: { createdAt: Instant; report: TimeReport }[];
}

// ---------- meetings ----------
export interface Decision {
  id: Guid;
  text: string;
}
export interface ActionItem {
  id: Guid;
  text: string;
  suggestedOwnerId: Guid | null;
  dueDate: DateOnly | null;
  taskId: Guid | null;
}
export interface MeetingRead {
  memberId: Guid;
  readAt: Instant;
}

export interface Meeting {
  id: Guid;
  title: string;
  heldAt: Instant;
  durationMinutes: number;
  summary: string;
  createdById: Guid;
  createdAt: Instant;
  decisions: Decision[];
  actionItems: ActionItem[];
  reads: MeetingRead[];
}

export interface MeetingSummary {
  id: Guid;
  title: string;
  heldAt: Instant;
  durationMinutes: number;
  readByMe: boolean;
}

export interface ActionItemInput {
  text: string;
  suggestedOwnerId?: Guid | null;
  dueDate?: DateOnly | null;
}

export interface CreateMeetingRequest {
  title: string;
  heldAt: Instant;
  durationMinutes: number;
  summary?: string | null;
  decisions?: string[];
  actionItems?: ActionItemInput[];
  logTime?: boolean;
}

export interface UpdateMeetingRequest {
  title: string;
  heldAt: Instant;
  durationMinutes: number;
  summary: string | null;
}

export interface ConvertActionItemRequest {
  ownerId?: Guid | null;
  priority?: TaskPriority;
}
export interface ConvertActionItemResponse {
  taskId: Guid;
  actionItem: ActionItem;
}

// ---------- capacity / checkins / personal ----------
export type CapacityLevel = "Green" | "Yellow" | "Red";

export interface MemberSignal {
  memberId: Guid;
  displayName: string;
  weekStart: DateOnly;
  level: CapacityLevel | null;
  note: string | null;
  updatedAt: Instant | null;
}

export interface Signal {
  memberId: Guid;
  weekStart: DateOnly;
  level: CapacityLevel;
  note: string | null;
  updatedAt: Instant;
}

export interface Checkin {
  memberId: Guid;
  date: DateOnly;
  done: string;
  next: string;
  blockers: string | null;
  createdAt: Instant;
  updatedAt: Instant;
}

export interface PersonalItem {
  id: Guid;
  title: string;
  done: boolean;
  dueDate: DateOnly | null;
  createdAt: Instant;
}

// ---------- minha semana ----------
export interface MyWeek {
  weekStart: DateOnly;
  weekEnd: DateOnly;
  tasks: {
    id: Guid;
    title: string;
    ownerId: Guid;
    status: WorkTaskStatus;
    priority: TaskPriority;
    dueDate: DateOnly;
    overdue: boolean;
    version: number;
  }[];
  personalItems: { id: Guid; title: string; dueDate: DateOnly | null }[];
  capacity: Omit<MemberSignal, "updatedAt">[];
  unreadMeetings: { id: Guid; title: string; heldAt: Instant; durationMinutes: number }[];
}
