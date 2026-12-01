import type { QueryClient } from "@tanstack/react-query";
import { create } from "zustand";
import { clearTokens, hasRefreshToken, isApiError, refreshSession } from "@/api/client";
import { getMe, getMembers } from "@/api/endpoints/members";
import { keys } from "@/api/keys";
import type { CurrentMember } from "@/api/types";

type SessionStatus = "booting" | "authenticated" | "anonymous";

interface SessionState {
  status: SessionStatus;
  me: CurrentMember | null;
  setAuthenticated: (me: CurrentMember) => void;
  setAnonymous: () => void;
}

export const useSession = create<SessionState>((set) => ({
  status: "booting",
  me: null,
  setAuthenticated: (me) => set({ status: "authenticated", me }),
  setAnonymous: () => set({ status: "anonymous", me: null }),
}));

/** `GET /members/me` + `GET /members`, já gravando no cache do Query. */
export async function loadIdentity(queryClient: QueryClient): Promise<CurrentMember> {
  const [me, members] = await Promise.all([getMe(), getMembers()]);
  queryClient.setQueryData(keys.me(), me);
  queryClient.setQueryData(keys.members(), members);
  useSession.getState().setAuthenticated(me);
  return me;
}

/**
 * Boot: refresh token salvo → `/auth/refresh` → identidade.
 * Retorna o status final. Lança só quando o servidor não respondeu (rede ou 5xx),
 * para a tela de cold start tentar de novo sem perder o refresh token.
 */
export async function boot(queryClient: QueryClient): Promise<SessionStatus> {
  if (!hasRefreshToken()) {
    useSession.getState().setAnonymous();
    return "anonymous";
  }
  try {
    await refreshSession();
    await loadIdentity(queryClient);
    return "authenticated";
  } catch (err) {
    if (isApiError(err) && (err.status === 0 || err.status >= 500)) throw err;
    clearTokens();
    useSession.getState().setAnonymous();
    return "anonymous";
  }
}

/** Logout local: a API não revoga token (API-GAPS #1). */
export function logout(queryClient: QueryClient) {
  clearTokens();
  queryClient.clear();
  useSession.getState().setAnonymous();
}
