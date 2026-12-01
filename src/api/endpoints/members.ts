import { api } from "../client";
import type { CurrentMember, Member } from "../types";

export const getMembers = () => api<Member[]>("/members");
export const getMe = () => api<CurrentMember>("/members/me");
