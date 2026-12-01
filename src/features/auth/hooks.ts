import { useQuery } from "@tanstack/react-query";
import { getMe, getMembers } from "@/api/endpoints/members";
import { keys } from "@/api/keys";
import type { CurrentMember, Guid, Member } from "@/api/types";
import { useSession } from "./session";

/** Usuário logado. Só use dentro do layout autenticado. */
export function useMe(): CurrentMember {
  const fromSession = useSession((s) => s.me);
  const { data } = useQuery({ queryKey: keys.me(), queryFn: getMe, staleTime: Infinity });
  const me = data ?? fromSession;
  if (!me) throw new Error("useMe fora de uma sessão autenticada");
  return me;
}

export function useMembers(): Member[] {
  const { data } = useQuery({
    queryKey: keys.members(),
    queryFn: getMembers,
    staleTime: Infinity,
  });
  return data ?? [];
}

export function useMember(id: Guid | null | undefined): Member | undefined {
  const members = useMembers();
  return id ? members.find((m) => m.id === id) : undefined;
}

/** O outro membro da dupla. */
export function useOtherMember(): Member | undefined {
  const me = useMe();
  return useMembers().find((m) => m.id !== me.id);
}

export const isTitular = (member: Pick<Member, "role"> | null | undefined) =>
  member?.role === "Titular";
