import { api } from "../client";
import type { CapacityLevel, DateOnly, MemberSignal, Signal } from "../types";

export const getCurrentCapacity = () => api<MemberSignal[]>("/capacity/current");

export const getCapacity = (weekStart: DateOnly) => api<MemberSignal[]>(`/capacity/${weekStart}`);

/** `weekStart` precisa ser uma segunda-feira. */
export const putCapacity = (
  weekStart: DateOnly,
  body: { level: CapacityLevel; note?: string | null },
) => api<Signal>(`/capacity/${weekStart}`, { method: "PUT", body });
