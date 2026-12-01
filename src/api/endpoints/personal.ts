import { api } from "../client";
import type { PersonalFilters } from "../keys";
import type { DateOnly, Guid, PagedResult, PersonalItem } from "../types";

export const listPersonalItems = (filters: PersonalFilters = {}) =>
  api<PagedResult<PersonalItem>>("/personal-items", { query: { ...filters } });

export const getPersonalItem = (id: Guid) => api<PersonalItem>(`/personal-items/${id}`);

export const createPersonalItem = (body: { title: string; dueDate?: DateOnly | null }) =>
  api<PersonalItem>("/personal-items", { method: "POST", body });

/** Para marcar como feito, envie `title` e `dueDate` atuais. */
export const updatePersonalItem = (
  id: Guid,
  body: { title: string; done: boolean; dueDate: DateOnly | null },
) => api<PersonalItem>(`/personal-items/${id}`, { method: "PUT", body });

export const deletePersonalItem = (id: Guid) =>
  api<void>(`/personal-items/${id}`, { method: "DELETE" });
