import { type QueryClient, useMutation, useQueryClient } from "@tanstack/react-query";
import { deleteMyPhoto, updateMe, uploadMyPhoto } from "@/api/endpoints/members";
import { hasCode } from "@/api/errors";
import { keys } from "@/api/keys";
import type { CurrentMember, Member } from "@/api/types";
import { useMe } from "./hooks";
import { useSession } from "./session";

/** Grava o perfil devolvido pela API em `me`, na sessão e na lista de membros. */
function applyMe(queryClient: QueryClient, me: CurrentMember) {
  queryClient.setQueryData(keys.me(), me);
  useSession.getState().setAuthenticated(me);
  const { email: _email, ...member } = me;
  queryClient.setQueryData<Member[]>(keys.members(), (list) =>
    list?.map((m) => (m.id === me.id ? member : m)),
  );
  // API.md: depois de mudar o perfil, recarregue GET /members.
  void queryClient.invalidateQueries({ queryKey: keys.members(), exact: true });
}

export function useUpdateName() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (displayName: string) => updateMe({ displayName }),
    onSuccess: (me) => {
      applyMe(queryClient, me);
      // Capacidade, minha semana e relatório trazem `displayName` prontos.
      void queryClient.invalidateQueries({ queryKey: keys.capacityAll() });
      void queryClient.invalidateQueries({ queryKey: keys.myWeek() });
      void queryClient.invalidateQueries({ queryKey: keys.reportAll() });
    },
  });
}

export function useUploadPhoto() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: uploadMyPhoto,
    onSuccess: (me) => applyMe(queryClient, me),
  });
}

export function useRemovePhoto() {
  const queryClient = useQueryClient();
  const me = useMe();
  return useMutation({
    mutationFn: async () => {
      try {
        await deleteMyPhoto();
      } catch (err) {
        // Já estava sem foto (removida em outra aba): o resultado é o mesmo.
        if (!hasCode(err, "members.photo_not_found")) throw err;
      }
    },
    onSuccess: () => applyMe(queryClient, { ...me, photoUrl: null }),
  });
}
