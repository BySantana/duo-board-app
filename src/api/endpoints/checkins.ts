import { api } from "../client";
import type { Checkin, DateOnly } from "../types";

export const getCheckins = (date?: DateOnly) => api<Checkin[]>("/checkins", { query: { date } });

export const putCheckin = (
  date: DateOnly,
  body: { done: string; next: string; blockers?: string | null },
) => api<Checkin>(`/checkins/${date}`, { method: "PUT", body });
