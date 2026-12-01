import { api } from "../client";
import type { TaskFilters } from "../keys";
import type {
  ChangeTaskStatusRequest,
  CreateTaskRequest,
  Guid,
  PagedResult,
  ReassignTaskRequest,
  Task,
  TaskDetails,
  UpdateTaskRequest,
} from "../types";

export const listTasks = (filters: TaskFilters = {}, signal?: AbortSignal) =>
  api<PagedResult<Task>>("/tasks", {
    query: { ...filters, stale: filters.stale ? true : undefined },
    signal,
  });

/**
 * Todas as páginas de um filtro, devolvidas como um único `PagedResult` (mesmo formato do
 * cache de `['tasks', …]`). Limite de segurança: 10 páginas de 100.
 */
export async function listAllTasks(
  filters: Omit<TaskFilters, "page" | "pageSize"> = {},
  signal?: AbortSignal,
): Promise<PagedResult<Task>> {
  const items: Task[] = [];
  let totalCount = 0;
  for (let page = 1; page <= 10; page++) {
    const result = await listTasks({ ...filters, page, pageSize: 100 }, signal);
    totalCount = result.totalCount;
    items.push(...result.items);
    if (items.length >= totalCount || result.items.length === 0) break;
  }
  return { items, page: 1, pageSize: items.length, totalCount };
}

export const getTask = (id: Guid) => api<TaskDetails>(`/tasks/${id}`);

export const createTask = (body: CreateTaskRequest) =>
  api<Task>("/tasks", { method: "POST", body });

/** Exige TODOS os campos: um campo omitido vira null. Monte com `toUpdateRequest`. */
export const updateTask = (id: Guid, body: UpdateTaskRequest) =>
  api<Task>(`/tasks/${id}`, { method: "PUT", body });

export const changeTaskStatus = (id: Guid, body: ChangeTaskStatusRequest) =>
  api<Task>(`/tasks/${id}/status`, { method: "POST", body });

export const reassignTask = (id: Guid, body: ReassignTaskRequest) =>
  api<Task>(`/tasks/${id}/reassign`, { method: "POST", body });

export const deleteTask = (id: Guid) => api<void>(`/tasks/${id}`, { method: "DELETE" });

/** Corpo completo do PUT a partir da tarefa atual, com as alterações por cima. */
export function toUpdateRequest(
  task: Task,
  patch: Partial<UpdateTaskRequest> = {},
): UpdateTaskRequest {
  return {
    title: task.title,
    description: task.description,
    priority: task.priority,
    dueDate: task.dueDate,
    estimateMinutes: task.estimateMinutes,
    version: task.version,
    ...patch,
  };
}
