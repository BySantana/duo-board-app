import { api } from "../client";
import type { MeetingFilters } from "../keys";
import type {
  ActionItemInput,
  ConvertActionItemRequest,
  ConvertActionItemResponse,
  CreateMeetingRequest,
  Guid,
  Meeting,
  MeetingSummary,
  PagedResult,
  UpdateMeetingRequest,
} from "../types";

export const listMeetings = (filters: MeetingFilters = {}) =>
  api<PagedResult<MeetingSummary>>("/meetings", {
    query: { ...filters, unread: filters.unread ? true : undefined },
  });

export const getMeeting = (id: Guid) => api<Meeting>(`/meetings/${id}`);

export const createMeeting = (body: CreateMeetingRequest) =>
  api<Meeting>("/meetings", { method: "POST", body });

export const updateMeeting = (id: Guid, body: UpdateMeetingRequest) =>
  api<Meeting>(`/meetings/${id}`, { method: "PUT", body });

export const deleteMeeting = (id: Guid) => api<void>(`/meetings/${id}`, { method: "DELETE" });

export const addDecision = (id: Guid, text: string) =>
  api<Meeting>(`/meetings/${id}/decisions`, { method: "POST", body: { text } });

export const deleteDecision = (id: Guid, decisionId: Guid) =>
  api<Meeting>(`/meetings/${id}/decisions/${decisionId}`, { method: "DELETE" });

export const addActionItem = (id: Guid, body: ActionItemInput) =>
  api<Meeting>(`/meetings/${id}/action-items`, { method: "POST", body });

export const deleteActionItem = (id: Guid, itemId: Guid) =>
  api<Meeting>(`/meetings/${id}/action-items/${itemId}`, { method: "DELETE" });

export const convertActionItem = (id: Guid, itemId: Guid, body: ConvertActionItemRequest = {}) =>
  api<ConvertActionItemResponse>(`/meetings/${id}/action-items/${itemId}/convert`, {
    method: "POST",
    body,
  });

export const markMeetingRead = (id: Guid) =>
  api<Meeting>(`/meetings/${id}/read`, { method: "POST" });
